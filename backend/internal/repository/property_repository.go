package repository

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/daivic/glen/backend/internal/database"
	"github.com/daivic/glen/backend/internal/models"
	"github.com/google/uuid"
	"github.com/shopspring/decimal"
)

// PropertyRepository handles all database operations for properties
type PropertyRepository struct {
	db *database.DB
}

// NewPropertyRepository creates a new property repository
func NewPropertyRepository(db *database.DB) *PropertyRepository {
	return &PropertyRepository{db: db}
}

// GetByID retrieves a property by its ID
func (r *PropertyRepository) GetByID(ctx context.Context, id uuid.UUID) (*models.Property, error) {
	query := `
		SELECT property_id, host_id, property_type, address_line1, address_line2, 
		       city, state, zip_code, 'US', NULL::float, NULL::float,
		       coalesce((mod(bathrooms,1))*2,0)::int, coalesce(floor(bathrooms),0)::int, coalesce(bedrooms,0), square_footage, description,
		       amenities, rent_amount, is_available, NULL::int,
		       created_at, updated_at
		FROM properties
		WHERE property_id = $1
	`

	property := &models.Property{}
	var addressLine2, additionalInfo sql.NullString
	var latitude, longitude sql.NullFloat64
	var squareFootage, leaseDuration sql.NullInt32
	var amenities []byte

	err := r.db.QueryRowContext(ctx, query, id).Scan(
		&property.PropertyID,
		&property.HostID,
		&property.PropertyType,
		&property.AddressLine1,
		&addressLine2,
		&property.City,
		&property.State,
		&property.Zipcode,
		&property.Country,
		&latitude,
		&longitude,
		&property.BathsHalf,
		&property.BathsFull,
		&property.Bedrooms,
		&squareFootage,
		&additionalInfo,
		&amenities,
		&property.RentAmount,
		&property.IsAvailable,
		&leaseDuration,
		&property.CreatedAt,
		&property.UpdatedAt,
	)

	if err != nil {
		return nil, err
	}

	// Convert nullable fields
	property.AddressLine2 = stringFromNull(addressLine2)
	property.AdditionalInfo = stringFromNull(additionalInfo)
	if latitude.Valid {
		property.Latitude = &latitude.Float64
	}
	if longitude.Valid {
		property.Longitude = &longitude.Float64
	}
	if squareFootage.Valid {
		sf := int(squareFootage.Int32)
		property.SquareFootage = &sf
	}
	if leaseDuration.Valid {
		ld := int(leaseDuration.Int32)
		property.LeaseDurationMonths = &ld
	}

	// Parse amenities JSON
	if amenities != nil {
		_ = json.Unmarshal(amenities, &property.Amenities)
	}

	return property, nil
}

// ListByHostID retrieves all properties for a specific host with pagination
func (r *PropertyRepository) ListByHostID(ctx context.Context, hostID uuid.UUID, limit, offset int) ([]*models.Property, int, error) {
	// Get total count
	var totalCount int
	countQuery := `SELECT COUNT(*) FROM properties WHERE host_id = $1`
	err := r.db.QueryRowContext(ctx, countQuery, hostID).Scan(&totalCount)
	if err != nil {
		return nil, 0, err
	}

	// Get properties
	query := `
		SELECT property_id, host_id, property_type, address_line1, address_line2, 
		       city, state, zip_code, 'US', NULL::float, NULL::float,
		       coalesce((mod(bathrooms,1))*2,0)::int, coalesce(floor(bathrooms),0)::int, coalesce(bedrooms,0), square_footage, description,
		       amenities, rent_amount, is_available, NULL::int,
		       created_at, updated_at
		FROM properties
		WHERE host_id = $1
		ORDER BY created_at DESC
		LIMIT $2 OFFSET $3
	`

	rows, err := r.db.QueryContext(ctx, query, hostID, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var properties []*models.Property
	for rows.Next() {
		property := &models.Property{}
		var addressLine2, additionalInfo sql.NullString
		var latitude, longitude sql.NullFloat64
		var squareFootage, leaseDuration sql.NullInt32
		var amenities []byte

		err := rows.Scan(
			&property.PropertyID,
			&property.HostID,
			&property.PropertyType,
			&property.AddressLine1,
			&addressLine2,
			&property.City,
			&property.State,
			&property.Zipcode,
			&property.Country,
			&latitude,
			&longitude,
			&property.BathsHalf,
			&property.BathsFull,
			&property.Bedrooms,
			&squareFootage,
			&additionalInfo,
			&amenities,
			&property.RentAmount,
			&property.IsAvailable,
			&leaseDuration,
			&property.CreatedAt,
			&property.UpdatedAt,
		)
		if err != nil {
			return nil, 0, err
		}

		// Convert nullable fields
		property.AddressLine2 = stringFromNull(addressLine2)
		property.AdditionalInfo = stringFromNull(additionalInfo)
		if latitude.Valid {
			property.Latitude = &latitude.Float64
		}
		if longitude.Valid {
			property.Longitude = &longitude.Float64
		}
		if squareFootage.Valid {
			sf := int(squareFootage.Int32)
			property.SquareFootage = &sf
		}
		if leaseDuration.Valid {
			ld := int(leaseDuration.Int32)
			property.LeaseDurationMonths = &ld
		}

		// Parse amenities JSON
		if amenities != nil {
			_ = json.Unmarshal(amenities, &property.Amenities)
		}

		properties = append(properties, property)
	}

	return properties, totalCount, nil
}

// PropertyFilter represents filters for listing available properties
type PropertyFilter struct {
	City         string
	State        string
	PropertyType models.PropertyType
	MinRent      *decimal.Decimal
	MaxRent      *decimal.Decimal
	MinBedrooms  *int
	MaxBedrooms  *int
}

// ListAvailable retrieves available properties with optional filtering and pagination
func (r *PropertyRepository) ListAvailable(ctx context.Context, filter PropertyFilter, limit, offset int) ([]*models.Property, int, error) {
	// Build dynamic query
	var conditions []string
	var args []interface{}
	argCounter := 1

	// Base condition - only available properties
	conditions = append(conditions, "is_available = true")

	// Add filters if provided
	if filter.City != "" {
		conditions = append(conditions, fmt.Sprintf("LOWER(city) = LOWER($%d)", argCounter))
		args = append(args, filter.City)
		argCounter++
	}

	if filter.State != "" {
		conditions = append(conditions, fmt.Sprintf("LOWER(state) = LOWER($%d)", argCounter))
		args = append(args, filter.State)
		argCounter++
	}

	if filter.PropertyType != "" {
		conditions = append(conditions, fmt.Sprintf("property_type = $%d", argCounter))
		args = append(args, filter.PropertyType)
		argCounter++
	}

	if filter.MinRent != nil {
		conditions = append(conditions, fmt.Sprintf("rent_amount >= $%d", argCounter))
		args = append(args, filter.MinRent)
		argCounter++
	}

	if filter.MaxRent != nil {
		conditions = append(conditions, fmt.Sprintf("rent_amount <= $%d", argCounter))
		args = append(args, filter.MaxRent)
		argCounter++
	}

	if filter.MinBedrooms != nil {
		conditions = append(conditions, fmt.Sprintf("bedrooms >= $%d", argCounter))
		args = append(args, *filter.MinBedrooms)
		argCounter++
	}

	if filter.MaxBedrooms != nil {
		conditions = append(conditions, fmt.Sprintf("bedrooms <= $%d", argCounter))
		args = append(args, *filter.MaxBedrooms)
		argCounter++
	}

	whereClause := strings.Join(conditions, " AND ")

	// Get total count
	var totalCount int
	countQuery := fmt.Sprintf("SELECT COUNT(*) FROM properties WHERE %s", whereClause)
	err := r.db.QueryRowContext(ctx, countQuery, args...).Scan(&totalCount)
	if err != nil {
		return nil, 0, err
	}

	// Get properties
	query := fmt.Sprintf(`
		SELECT property_id, host_id, property_type, address_line1, address_line2, 
		       city, state, zip_code, 'US', NULL::float, NULL::float,
		       coalesce((mod(bathrooms,1))*2,0)::int, coalesce(floor(bathrooms),0)::int, coalesce(bedrooms,0), square_footage, description,
		       amenities, rent_amount, is_available, NULL::int,
		       created_at, updated_at
		FROM properties
		WHERE %s
		ORDER BY created_at DESC
		LIMIT $%d OFFSET $%d
	`, whereClause, argCounter, argCounter+1)

	args = append(args, limit, offset)

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var properties []*models.Property
	for rows.Next() {
		property := &models.Property{}
		var addressLine2, additionalInfo sql.NullString
		var latitude, longitude sql.NullFloat64
		var squareFootage, leaseDuration sql.NullInt32
		var amenities []byte

		err := rows.Scan(
			&property.PropertyID,
			&property.HostID,
			&property.PropertyType,
			&property.AddressLine1,
			&addressLine2,
			&property.City,
			&property.State,
			&property.Zipcode,
			&property.Country,
			&latitude,
			&longitude,
			&property.BathsHalf,
			&property.BathsFull,
			&property.Bedrooms,
			&squareFootage,
			&additionalInfo,
			&amenities,
			&property.RentAmount,
			&property.IsAvailable,
			&leaseDuration,
			&property.CreatedAt,
			&property.UpdatedAt,
		)
		if err != nil {
			return nil, 0, err
		}

		// Convert nullable fields (same as above)
		property.AddressLine2 = stringFromNull(addressLine2)
		property.AdditionalInfo = stringFromNull(additionalInfo)
		if latitude.Valid {
			property.Latitude = &latitude.Float64
		}
		if longitude.Valid {
			property.Longitude = &longitude.Float64
		}
		if squareFootage.Valid {
			sf := int(squareFootage.Int32)
			property.SquareFootage = &sf
		}
		if leaseDuration.Valid {
			ld := int(leaseDuration.Int32)
			property.LeaseDurationMonths = &ld
		}

		_ = json.Unmarshal(amenities, &property.Amenities)

		properties = append(properties, property)
	}

	return properties, totalCount, nil
}
