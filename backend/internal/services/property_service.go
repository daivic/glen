package services

import (
	"context"
	"database/sql"
	"log"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"github.com/daivic/glen/backend/internal/database"
	"github.com/daivic/glen/backend/internal/models"
	"github.com/daivic/glen/backend/internal/repository"
	pb "github.com/daivic/glen/backend/proto/property"
)

// PropertyService implements the gRPC PropertyService
type PropertyService struct {
	pb.UnimplementedPropertyServiceServer
	propertyRepo *repository.PropertyRepository
}

// NewPropertyService creates a new property service
func NewPropertyService(db *database.DB) *PropertyService {
	return &PropertyService{
		propertyRepo: repository.NewPropertyRepository(db),
	}
}

// ListMyProperties returns properties owned by the authenticated user
func (s *PropertyService) ListMyProperties(ctx context.Context, req *pb.ListMyPropertiesRequest) (*pb.ListPropertiesResponse, error) {
	// Get user ID from context (set by auth interceptor)
	userIDStr := ctx.Value("user_id")
	if userIDStr == nil {
		return nil, status.Error(codes.Unauthenticated, "User not authenticated")
	}
	
	hostID, err := uuid.Parse(userIDStr.(string))
	if err != nil {
		log.Printf("Invalid user ID in context: %v", err)
		return nil, status.Error(codes.Internal, "Invalid user ID")
	}
	
	// Validate pagination
	page := req.Page
	if page < 1 {
		page = 1
	}
	
	pageSize := req.PageSize
	if pageSize < 1 {
		pageSize = 20
	} else if pageSize > 100 {
		pageSize = 100
	}
	
	offset := (page - 1) * pageSize
	
	// Fetch properties from repository
	properties, totalCount, err := s.propertyRepo.ListByHostID(ctx, hostID, int(pageSize), int(offset))
	if err != nil {
		log.Printf("Error fetching properties: %v", err)
		return nil, status.Error(codes.Internal, "Failed to fetch properties")
	}
	
	// Convert to proto format
	pbProperties := make([]*pb.Property, len(properties))
	for i, prop := range properties {
		pbProperties[i] = propertyToProto(prop)
	}
	
	// Calculate if there's a next page
	hasNextPage := (page * pageSize) < int32(totalCount)
	
	return &pb.ListPropertiesResponse{
		Properties:  pbProperties,
		TotalCount:  int32(totalCount),
		Page:        page,
		PageSize:    pageSize,
		HasNextPage: hasNextPage,
	}, nil
}

// ListAvailableProperties returns available properties with optional filters
func (s *PropertyService) ListAvailableProperties(ctx context.Context, req *pb.ListAvailablePropertiesRequest) (*pb.ListPropertiesResponse, error) {
	// Validate pagination
	page := req.Page
	if page < 1 {
		page = 1
	}
	
	pageSize := req.PageSize
	if pageSize < 1 {
		pageSize = 20
	} else if pageSize > 100 {
		pageSize = 100
	}
	
	offset := (page - 1) * pageSize
	
	// Build filter
	filter := repository.PropertyFilter{
		City:  req.City,
		State: req.State,
	}
	
	// Convert property type
	if req.PropertyType != pb.PropertyType_PROPERTY_TYPE_UNSPECIFIED {
		filter.PropertyType = protoToPropertyType(req.PropertyType)
	}
	
	// Convert rent filters
	if req.MinRent != "" {
		minRent, err := decimal.NewFromString(req.MinRent)
		if err == nil {
			filter.MinRent = &minRent
		}
	}
	
	if req.MaxRent != "" {
		maxRent, err := decimal.NewFromString(req.MaxRent)
		if err == nil {
			filter.MaxRent = &maxRent
		}
	}
	
	// Bedroom filters
	if req.MinBedrooms > 0 {
		minBed := int(req.MinBedrooms)
		filter.MinBedrooms = &minBed
	}
	
	if req.MaxBedrooms > 0 {
		maxBed := int(req.MaxBedrooms)
		filter.MaxBedrooms = &maxBed
	}
	
	// Fetch properties from repository
	properties, totalCount, err := s.propertyRepo.ListAvailable(ctx, filter, int(pageSize), int(offset))
	if err != nil {
		log.Printf("Error fetching available properties: %v", err)
		return nil, status.Error(codes.Internal, "Failed to fetch properties")
	}
	
	// Convert to proto format
	pbProperties := make([]*pb.Property, len(properties))
	for i, prop := range properties {
		pbProperties[i] = propertyToProto(prop)
	}
	
	// Calculate if there's a next page
	hasNextPage := (page * pageSize) < int32(totalCount)
	
	return &pb.ListPropertiesResponse{
		Properties:  pbProperties,
		TotalCount:  int32(totalCount),
		Page:        page,
		PageSize:    pageSize,
		HasNextPage: hasNextPage,
	}, nil
}

// GetProperty returns details of a specific property
func (s *PropertyService) GetProperty(ctx context.Context, req *pb.GetPropertyRequest) (*pb.PropertyResponse, error) {
	if req.PropertyId == "" {
		return nil, status.Error(codes.InvalidArgument, "Property ID is required")
	}
	
	propertyID, err := uuid.Parse(req.PropertyId)
	if err != nil {
		return nil, status.Error(codes.InvalidArgument, "Invalid property ID format")
	}
	
	// Fetch property from repository
	property, err := s.propertyRepo.GetByID(ctx, propertyID)
	if err == sql.ErrNoRows {
		return nil, status.Error(codes.NotFound, "Property not found")
	} else if err != nil {
		log.Printf("Error fetching property: %v", err)
		return nil, status.Error(codes.Internal, "Failed to fetch property")
	}
	
	return &pb.PropertyResponse{
		Property: propertyToProto(property),
	}, nil
}

// Helper function to convert model to proto
func propertyToProto(p *models.Property) *pb.Property {
	pbProp := &pb.Property{
		PropertyId:          p.PropertyID.String(),
		HostId:              p.HostID.String(),
		PropertyType:        propertyTypeToProto(p.PropertyType),
		AddressLine1:        p.AddressLine1,
		City:                p.City,
		State:               p.State,
		Zipcode:             p.Zipcode,
		Country:             p.Country,
		BathsHalf:           int32(p.BathsHalf),
		BathsFull:           int32(p.BathsFull),
		Bedrooms:            int32(p.Bedrooms),
		Amenities:           p.Amenities,
		RentAmount:          p.RentAmount.String(),
		IsAvailable:         p.IsAvailable,
		CreatedAt:           p.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt:           p.UpdatedAt.Format("2006-01-02T15:04:05Z"),
	}
	
	// Handle optional fields
	if p.AddressLine2 != nil {
		pbProp.AddressLine2 = *p.AddressLine2
	}
	if p.Latitude != nil {
		pbProp.Latitude = *p.Latitude
	}
	if p.Longitude != nil {
		pbProp.Longitude = *p.Longitude
	}
	if p.SquareFootage != nil {
		pbProp.SquareFootage = int32(*p.SquareFootage)
	}
	if p.AdditionalInfo != nil {
		pbProp.AdditionalInfo = *p.AdditionalInfo
	}
	if p.LeaseDurationMonths != nil {
		pbProp.LeaseDurationMonths = int32(*p.LeaseDurationMonths)
	}
	
	return pbProp
}

// Helper function to convert property type to proto
func propertyTypeToProto(pt models.PropertyType) pb.PropertyType {
	switch pt {
	case models.PropertyTypeRoom:
		return pb.PropertyType_ROOM
	case models.PropertyTypeHome:
		return pb.PropertyType_HOME
	case models.PropertyTypeApartment:
		return pb.PropertyType_APARTMENT
	default:
		return pb.PropertyType_PROPERTY_TYPE_UNSPECIFIED
	}
}

// Helper function to convert proto property type to model
func protoToPropertyType(pt pb.PropertyType) models.PropertyType {
	switch pt {
	case pb.PropertyType_ROOM:
		return models.PropertyTypeRoom
	case pb.PropertyType_HOME:
		return models.PropertyTypeHome
	case pb.PropertyType_APARTMENT:
		return models.PropertyTypeApartment
	default:
		return ""
	}
}
