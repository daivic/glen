package models

import (
	"time"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"
)

// PropertyType represents the type of property
type PropertyType string

const (
	PropertyTypeRoom      PropertyType = "ROOM"
	PropertyTypeHome      PropertyType = "HOME"
	PropertyTypeApartment PropertyType = "APARTMENT"
)

// Property represents a rental property
type Property struct {
	PropertyID          uuid.UUID       `json:"property_id"`
	HostID              uuid.UUID       `json:"host_id"`
	PropertyType        PropertyType    `json:"property_type"`
	AddressLine1        string          `json:"address_line1"`
	AddressLine2        *string         `json:"address_line2,omitempty"`
	City                string          `json:"city"`
	State               string          `json:"state"`
	Zipcode             string          `json:"zipcode"`
	Country             string          `json:"country"`
	Latitude            *float64        `json:"latitude,omitempty"`
	Longitude           *float64        `json:"longitude,omitempty"`
	BathsHalf           int             `json:"baths_half"`
	BathsFull           int             `json:"baths_full"`
	Bedrooms            int             `json:"bedrooms"`
	SquareFootage       *int            `json:"square_footage,omitempty"`
	AdditionalInfo      *string         `json:"additional_info,omitempty"`
	Amenities           []string        `json:"amenities,omitempty"`
	RentAmount          decimal.Decimal `json:"rent_amount"`
	IsAvailable         bool            `json:"is_available"`
	LeaseDurationMonths *int            `json:"lease_duration_months,omitempty"`
	CreatedAt           time.Time       `json:"created_at"`
	UpdatedAt           time.Time       `json:"updated_at"`
}

// NewProperty creates a new property with required fields
func NewProperty(hostID uuid.UUID, propertyType PropertyType, address1, city, state, zipcode, country string, rentAmount decimal.Decimal) *Property {
	return &Property{
		PropertyID:   uuid.New(),
		HostID:       hostID,
		PropertyType: propertyType,
		AddressLine1: address1,
		City:         city,
		State:        state,
		Zipcode:      zipcode,
		Country:      country,
		RentAmount:   rentAmount,
		IsAvailable:  true,
		Amenities:    []string{},
		CreatedAt:    time.Now(),
		UpdatedAt:    time.Now(),
	}
}
