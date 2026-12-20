package services

import (
	"context"
	"database/sql"
	"errors"
	"log"
	"net/mail"
	"strings"

	"golang.org/x/crypto/bcrypt"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"github.com/daivic/glen/backend/internal/auth"
	"github.com/daivic/glen/backend/internal/database"
	"github.com/daivic/glen/backend/internal/models"
	"github.com/daivic/glen/backend/internal/repository"
	pb "github.com/daivic/glen/backend/proto/auth"
)

// AuthService implements the gRPC AuthService
type AuthService struct {
	pb.UnimplementedAuthServiceServer
	userRepo     *repository.UserRepository
	tokenManager *auth.TokenManager
}

// NewAuthService creates a new authentication service
func NewAuthService(db *database.DB) *AuthService {
	return &AuthService{
		userRepo:     repository.NewUserRepository(db),
		tokenManager: auth.NewTokenManager(db.DB),
	}
}

// Register creates a new user account
func (s *AuthService) Register(ctx context.Context, req *pb.RegisterRequest) (*pb.RegisterResponse, error) {
	// Validate input
	if req.Email == "" || req.Password == "" {
		return &pb.RegisterResponse{
			Success: false,
			Message: "Email and password are required",
		}, nil
	}

	req.Email = strings.TrimSpace(req.Email)
	address, err := mail.ParseAddress(req.Email)
	if err != nil || address.Address != req.Email || len(req.Password) < 8 || len(req.Password) > 72 || strings.HasSuffix(req.Email, "@demo.glen.invalid") {
		return &pb.RegisterResponse{Message: "Use a valid email and an 8–72 byte password."}, nil
	}
	// Check if user already exists
	exists, err := s.userRepo.EmailExists(ctx, req.Email)
	if err != nil {
		log.Printf("Database error checking existing user: %v", err)
		return nil, status.Error(codes.Internal, "Internal server error")
	}

	if exists {
		return &pb.RegisterResponse{
			Success: false,
			Message: "User with this email already exists",
		}, nil
	}

	// Hash the password
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		log.Printf("Error hashing password: %v", err)
		return nil, status.Error(codes.Internal, "Failed to process password")
	}

	// Create new user model
	user := models.NewUser(req.Email, string(hashedPassword))
	if req.FirstName != "" {
		user.FirstName = &req.FirstName
	}
	if req.LastName != "" {
		user.LastName = &req.LastName
	}
	if req.PhoneNumber != "" {
		user.PhoneNumber = &req.PhoneNumber
	}

	// Save to database
	err = s.userRepo.Create(ctx, user)
	if err != nil {
		log.Printf("Error creating user: %v", err)
		return nil, status.Error(codes.Internal, "Failed to create user")
	}

	// Generate JWT token
	token, err := s.tokenManager.GenerateToken(user.UserID, user.Email)
	if err != nil {
		log.Printf("Error generating token: %v", err)
		return nil, status.Error(codes.Internal, "Failed to generate authentication token")
	}

	return &pb.RegisterResponse{
		Success:     true,
		Message:     "User registered successfully",
		UserId:      user.UserID.String(),
		AccessToken: token,
	}, nil
}

// Login authenticates a user and returns a token
func (s *AuthService) Login(ctx context.Context, req *pb.LoginRequest) (*pb.LoginResponse, error) {
	// Validate input
	if req.Email == "" || req.Password == "" {
		return &pb.LoginResponse{
			Success: false,
			Message: "Email and password are required",
		}, nil
	}

	// Fetch user from repository
	user, err := s.userRepo.GetByEmail(ctx, req.Email)
	if err == sql.ErrNoRows {
		return &pb.LoginResponse{
			Success: false,
			Message: "Invalid email or password",
		}, nil
	} else if err != nil {
		log.Printf("Database error during login: %v", err)
		return nil, status.Error(codes.Internal, "Internal server error")
	}

	// Verify password
	err = bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password))
	if err != nil {
		return &pb.LoginResponse{
			Success: false,
			Message: "Invalid email or password",
		}, nil
	}

	// Generate JWT token
	token, err := s.tokenManager.GenerateToken(user.UserID, user.Email)
	if err != nil {
		log.Printf("Error generating token: %v", err)
		return nil, status.Error(codes.Internal, "Failed to generate authentication token")
	}

	// Build user response
	pbUser := &pb.User{
		UserId:    user.UserID.String(),
		Email:     user.Email,
		CreatedAt: user.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt: user.UpdatedAt.Format("2006-01-02T15:04:05Z"),
	}

	if user.FirstName != nil {
		pbUser.FirstName = *user.FirstName
	}
	if user.LastName != nil {
		pbUser.LastName = *user.LastName
	}
	if user.PhoneNumber != nil {
		pbUser.PhoneNumber = *user.PhoneNumber
	}

	return &pb.LoginResponse{
		Success:     true,
		Message:     "Login successful",
		UserId:      user.UserID.String(),
		AccessToken: token,
		User:        pbUser,
	}, nil
}

// Validate checks if a token is valid
func (s *AuthService) Validate(ctx context.Context, req *pb.ValidateRequest) (*pb.ValidateResponse, error) {
	if req.AccessToken == "" {
		return &pb.ValidateResponse{
			Valid:   false,
			Message: "Token is required",
		}, nil
	}

	claims, err := s.tokenManager.ValidateToken(req.AccessToken)
	if err != nil {
		if errors.Is(err, auth.ErrExpiredToken) {
			return &pb.ValidateResponse{
				Valid:   false,
				Message: "Token has expired",
			}, nil
		}
		return &pb.ValidateResponse{
			Valid:   false,
			Message: "Invalid token",
		}, nil
	}

	return &pb.ValidateResponse{
		Valid:   true,
		UserId:  claims.UserID,
		Message: "Token is valid",
	}, nil
}
