package portal

import (
	"bytes"
	"context"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"mime"
	"net/http"
	"os/exec"
	"strings"
	"time"
	"unicode/utf8"
)

var parsing = make(chan struct{}, 2)

func extract(ctx context.Context, b []byte) (string, error) {
	if len(b) == 0 {
		return "", validation("Choose a non-empty file.")
	}
	var program string
	var args []string
	switch http.DetectContentType(b) {
	case "application/pdf":
		program = "pdftotext"
		args = []string{"-l", "50", "-layout", "-", "-"}
	case "image/jpeg", "image/png":
		c, _, e := image.DecodeConfig(bytes.NewReader(b))
		if e != nil || int64(c.Width)*int64(c.Height) > 20000000 {
			return "", validation("Use a JPG or PNG under 20 megapixels.")
		}
		program = "tesseract"
		args = []string{"stdin", "stdout", "-l", "eng"}
	default:
		if !utf8.Valid(b) || bytes.ContainsRune(b, 0) || !strings.HasPrefix(http.DetectContentType(b), "text/plain") {
			return "", validation("Choose PDF, JPG, PNG, UTF-8 text or CSV.")
		}
		if len(b) > 500000 {
			return "", validation("Use a text file smaller than 500 KB.")
		}
		return strings.TrimSpace(string(b)), nil
	}
	select {
	case parsing <- struct{}{}:
		defer func() { <-parsing }()
	default:
		return "", validation("Parser busy. Try again shortly.")
	}
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, program, args...)
	cmd.Stdin = bytes.NewReader(b)
	out, e := cmd.StdoutPipe()
	if e != nil {
		return "", e
	}
	if e = cmd.Start(); e != nil {
		return "", validation("File parser unavailable.")
	}
	text, e := io.ReadAll(io.LimitReader(out, 500001))
	out.Close()
	if cmd.Wait() != nil || e != nil || len(text) > 500000 {
		return "", validation("Cannot read this file. Try a smaller, unlocked document.")
	}
	return strings.TrimSpace(strings.ReplaceAll(string(text), "\x00", "")), nil
}

func (s server) files(w http.ResponseWriter, r *http.Request, u string) {
	id := r.URL.Query().Get("id")
	switch r.Method {
	case "DELETE":
		res, e := s.db.Exec("delete from files where id=$1 and owner_id=$2", id, u)
		if e != nil {
			http.Error(w, "Unable to delete. Files attached to bills are retained for the payment record.", 409)
			return
		}
		if n, _ := res.RowsAffected(); n == 1 {
			reply(w, true)
			return
		}
		http.NotFound(w, r)
	case "GET":
		var b []byte
		var name, text string
		if s.db.QueryRow("select name,content,extracted from files where id=$1 and owner_id=$2", id, u).Scan(&name, &b, &text) != nil {
			http.NotFound(w, r)
			return
		}
		if r.URL.Query().Has("text") {
			reply(w, map[string]string{"text": text})
			return
		}
		w.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": name}))
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Write(b)
	case "POST":
		r.Body = http.MaxBytesReader(w, r.Body, 9<<20)
		f, info, e := r.FormFile("file")
		if e != nil {
			http.Error(w, "Choose a file up to 8 MB.", 400)
			return
		}
		defer f.Close()
		b, e := io.ReadAll(f)
		if e != nil || len(b) > 8<<20 {
			http.Error(w, "Maximum size is 8 MB.", 400)
			return
		}
		text, e := extract(r.Context(), b)
		if e != nil {
			http.Error(w, e.Error(), 422)
			return
		}
		property := r.FormValue("property")
		e = s.db.QueryRow(`insert into files (owner_id,property_id,name,category,content,extracted)
 select $1,nullif($2,'')::uuid,$3,$4,$5,$6 where $2='' or exists(select from properties where host_id=$1 and property_id=nullif($2,'')::uuid) or exists(select from leases where guest_id=$1 and property_id=nullif($2,'')::uuid) returning id`, u, property, info.Filename, r.FormValue("category"), b, text).Scan(&id)
		if e != nil {
			http.Error(w, "Check the property and file name.", 422)
			return
		}
		reply(w, map[string]string{"id": id, "text": text})
	default:
		http.Error(w, "Unsupported request", 405)
	}
}
