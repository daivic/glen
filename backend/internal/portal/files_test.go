package portal

import (
	"context"
	"strings"
	"testing"
)

func TestExtractText(t *testing.T) {
	ctx := context.Background()
	got, e := extract(ctx, []byte("Date,Amount\n2026-01-01,700\n"))
	if e != nil || got != "Date,Amount\n2026-01-01,700" {
		t.Fatal(got, e)
	}
	for _, bad := range []string{"", "a\x00b", "<html>test</html>", strings.Repeat("A", 500001)} {
		if _, e := extract(ctx, []byte(bad)); e == nil {
			t.Fatal("unsupported file accepted")
		}
	}
}
