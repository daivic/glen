package auth

import (
	"crypto/rand"
	"database/sql"
	"errors"
	"os"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

var ephemeralSecret = rand.Text() + rand.Text()
var (
	ErrInvalidToken = errors.New("invalid token")
	ErrExpiredToken = errors.New("token has expired")
)

// Claims represents the JWT claims
type Claims struct {
	IssuedMicros int64  `json:"issued_us"`
	UserID       string `json:"user_id"`
	Email        string `json:"email"`
	jwt.RegisteredClaims
}

// TokenManager handles JWT operations
type TokenManager struct {
	db        *sql.DB
	secretKey []byte
	issuer    string
	duration  time.Duration
}

// NewTokenManager creates a new token manager
func NewTokenManager(db *sql.DB) *TokenManager {
	secretKey := os.Getenv("JWT_SECRET")
	if secretKey == "" {
		// Unset secrets yield process-local sessions that expire on restart.
		secretKey = ephemeralSecret
	}

	return &TokenManager{
		db: db, secretKey: []byte(secretKey),
		issuer:   "glen-api",
		duration: 24 * time.Hour, // Tokens valid for 24 hours
	}
}

// GenerateToken creates a new JWT token for a user
func (tm *TokenManager) GenerateToken(userID uuid.UUID, email string) (string, error) {
	claims := &Claims{
		IssuedMicros: time.Now().UnixMicro(), UserID: userID.String(),
		Email: email,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(tm.duration)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
			NotBefore: jwt.NewNumericDate(time.Now()),
			Issuer:    tm.issuer,
			Subject:   userID.String(),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString(tm.secretKey)
}

// ValidateToken verifies and parses a JWT token
func (tm *TokenManager) ValidateToken(tokenString string) (*Claims, error) {
	token, err := jwt.ParseWithClaims(tokenString, &Claims{}, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, errors.New("unexpected signing method")
		}
		return tm.secretKey, nil
	}, jwt.WithValidMethods([]string{"HS256"}), jwt.WithExpirationRequired(), jwt.WithIssuer(tm.issuer))

	if err != nil {
		return nil, err
	}

	if claims, ok := token.Claims.(*Claims); ok && token.Valid {
		var valid bool
		if err := tm.db.QueryRow("select credentials_changed is null or credentials_changed<=$1 from users where user_id=$2", time.UnixMicro(claims.IssuedMicros), claims.UserID).Scan(&valid); err != nil || !valid {
			return nil, ErrInvalidToken
		}
		return claims, nil
	}

	return nil, ErrInvalidToken
}
