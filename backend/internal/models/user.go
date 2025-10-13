package models

import (
	"time"

	"github.com/google/uuid"
)

// User represents a user in the system
type User struct {
	UserID      uuid.UUID `db:"user_id"`
	Email       string    `db:"email"`
	PasswordHash string    `db:"password_hash"`
	FirstName   *string   `db:"first_name"`
	LastName    *string   `db:"last_name"`
	PhoneNumber *string   `db:"phone_number"`
	CreatedAt   time.Time `db:"created_at"`
	UpdatedAt   time.Time `db:"updated_at"`
}

// NewUser creates a new User instance
func NewUser(email, passwordHash string) *User {
	return &User{
		UserID:       uuid.New(),
		Email:        email,
		PasswordHash: passwordHash,
		CreatedAt:    time.Now(),
		UpdatedAt:    time.Now(),
	}
}
