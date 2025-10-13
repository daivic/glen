package repository

import (
	"context"
	"database/sql"

	"github.com/daivic/glen/backend/internal/database"
	"github.com/daivic/glen/backend/internal/models"
	"github.com/google/uuid"
)

// UserRepository handles all database operations for users
type UserRepository struct {
	db *database.DB
}

// NewUserRepository creates a new user repository
func NewUserRepository(db *database.DB) *UserRepository {
	return &UserRepository{db: db}
}

// Create inserts a new user into the database
func (r *UserRepository) Create(ctx context.Context, user *models.User) error {
	query := `
		INSERT INTO users (user_id, email, password_hash, first_name, last_name, phone_number)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING created_at, updated_at
	`
	
	err := r.db.QueryRowContext(
		ctx, query,
		user.UserID,
		user.Email,
		user.PasswordHash,
		nullableString(user.FirstName),
		nullableString(user.LastName),
		nullableString(user.PhoneNumber),
	).Scan(&user.CreatedAt, &user.UpdatedAt)
	
	return err
}

// GetByEmail retrieves a user by their email
func (r *UserRepository) GetByEmail(ctx context.Context, email string) (*models.User, error) {
	user := &models.User{}
	query := `
		SELECT user_id, email, password_hash, first_name, last_name, phone_number, created_at, updated_at
		FROM users
		WHERE email = $1
	`
	
	var firstName, lastName, phoneNumber sql.NullString
	
	err := r.db.QueryRowContext(ctx, query, email).Scan(
		&user.UserID,
		&user.Email,
		&user.PasswordHash,
		&firstName,
		&lastName,
		&phoneNumber,
		&user.CreatedAt,
		&user.UpdatedAt,
	)
	
	if err != nil {
		return nil, err
	}
	
	// Convert nullable fields
	user.FirstName = stringFromNull(firstName)
	user.LastName = stringFromNull(lastName)
	user.PhoneNumber = stringFromNull(phoneNumber)
	
	return user, nil
}

// GetByID retrieves a user by their ID
func (r *UserRepository) GetByID(ctx context.Context, id uuid.UUID) (*models.User, error) {
	user := &models.User{}
	query := `
		SELECT user_id, email, password_hash, first_name, last_name, phone_number, created_at, updated_at
		FROM users
		WHERE user_id = $1
	`
	
	var firstName, lastName, phoneNumber sql.NullString
	
	err := r.db.QueryRowContext(ctx, query, id).Scan(
		&user.UserID,
		&user.Email,
		&user.PasswordHash,
		&firstName,
		&lastName,
		&phoneNumber,
		&user.CreatedAt,
		&user.UpdatedAt,
	)
	
	if err != nil {
		return nil, err
	}
	
	user.FirstName = stringFromNull(firstName)
	user.LastName = stringFromNull(lastName)
	user.PhoneNumber = stringFromNull(phoneNumber)
	
	return user, nil
}

// EmailExists checks if a user with the given email already exists
func (r *UserRepository) EmailExists(ctx context.Context, email string) (bool, error) {
	var exists bool
	query := `SELECT EXISTS(SELECT 1 FROM users WHERE email = $1)`
	
	err := r.db.QueryRowContext(ctx, query, email).Scan(&exists)
	return exists, err
}

// Helper functions
func nullableString(s *string) sql.NullString {
	if s == nil || *s == "" {
		return sql.NullString{Valid: false}
	}
	return sql.NullString{String: *s, Valid: true}
}

func stringFromNull(ns sql.NullString) *string {
	if !ns.Valid {
		return nil
	}
	return &ns.String
}
