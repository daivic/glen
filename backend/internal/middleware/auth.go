package middleware

import (
	"context"
	"strings"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"

	"github.com/daivic/glen/backend/internal/auth"
)

// AuthInterceptor creates a gRPC interceptor for authentication
func AuthInterceptor(tokenManager *auth.TokenManager) grpc.UnaryServerInterceptor {
	return func(ctx context.Context, req interface{}, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (interface{}, error) {
		// Skip auth for certain methods
		if shouldSkipAuth(info.FullMethod) {
			return handler(ctx, req)
		}

		// Extract token from metadata
		md, ok := metadata.FromIncomingContext(ctx)
		if !ok {
			return nil, status.Error(codes.Unauthenticated, "Missing metadata")
		}

		// Look for authorization header
		authHeader := md.Get("authorization")
		if len(authHeader) == 0 {
			return nil, status.Error(codes.Unauthenticated, "Missing authorization header")
		}

		// Extract bearer token
		token := extractToken(authHeader[0])
		if token == "" {
			return nil, status.Error(codes.Unauthenticated, "Invalid authorization header format")
		}

		// Validate token
		claims, err := tokenManager.ValidateToken(token)
		if err != nil {
			return nil, status.Error(codes.Unauthenticated, "Invalid or expired token")
		}

		// Add user info to context
		ctx = context.WithValue(ctx, "user_id", claims.UserID)
		ctx = context.WithValue(ctx, "email", claims.Email)

		// Continue with the request
		return handler(ctx, req)
	}
}

// shouldSkipAuth determines if a method should skip authentication
func shouldSkipAuth(method string) bool {
	// List of methods that don't require authentication
	publicMethods := []string{
		"/auth.AuthService/Register",
		"/auth.AuthService/Login",
		"/property.PropertyService/ListAvailableProperties",
		"/property.PropertyService/GetProperty",
	}

	for _, publicMethod := range publicMethods {
		if method == publicMethod {
			return true
		}
	}
	return false
}

// extractToken extracts the token from the authorization header
func extractToken(authHeader string) string {
	// Expected format: "Bearer <token>"
	parts := strings.Split(authHeader, " ")
	if len(parts) != 2 || strings.ToLower(parts[0]) != "bearer" {
		return ""
	}
	return parts[1]
}
