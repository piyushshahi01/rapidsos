package services

import (
	"context"
	"errors"
	"time"

	"rapidsos-backend/internal/models"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

type ShelterService struct {
	shelters *mongo.Collection
	bookings *mongo.Collection
}

func NewShelterService(db *mongo.Database) *ShelterService {
	ctx := context.Background()

	// Create 2dsphere index for geospatial queries
	shelters := db.Collection("shelters")
	shelters.Indexes().CreateOne(ctx, mongo.IndexModel{
		Keys: bson.D{{Key: "location", Value: "2dsphere"}},
	})

	return &ShelterService{
		shelters: shelters,
		bookings: db.Collection("bookings"),
	}
}

func (s *ShelterService) CreateShelter(req models.CreateShelterRequest, createdBy string) (*models.Shelter, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	shelter := models.Shelter{
		Name:        req.Name,
		Address:     req.Address,
		Location:    models.GeoLocation{Type: "Point", Coordinates: []float64{req.Longitude, req.Latitude}},
		Capacity:    req.Capacity,
		BookedBeds:  0,
		Status:      "active",
		Description: req.Description,
		CreatedBy:   createdBy,
		CreatedAt:   time.Now(),
	}

	result, err := s.shelters.InsertOne(ctx, shelter)
	if err != nil {
		return nil, err
	}

	shelter.ID = result.InsertedID.(primitive.ObjectID)
	return &shelter, nil
}

func (s *ShelterService) GetAllShelters() ([]models.Shelter, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	cursor, err := s.shelters.Find(ctx, bson.M{})
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var shelters []models.Shelter
	if err := cursor.All(ctx, &shelters); err != nil {
		return nil, err
	}
	if shelters == nil {
		shelters = []models.Shelter{}
	}
	return shelters, nil
}

func (s *ShelterService) GetShelterByID(id string) (*models.Shelter, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	objID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return nil, err
	}

	var shelter models.Shelter
	err = s.shelters.FindOne(ctx, bson.M{"_id": objID}).Decode(&shelter)
	if err != nil {
		return nil, err
	}
	return &shelter, nil
}

func (s *ShelterService) GetNearbyShelters(lng, lat, radius float64) ([]models.Shelter, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	filter := bson.M{
		"location": bson.M{
			"$near": bson.M{
				"$geometry":    bson.M{"type": "Point", "coordinates": bson.A{lng, lat}},
				"$maxDistance": radius,
			},
		},
		"status": "active",
	}

	cursor, err := s.shelters.Find(ctx, filter)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var shelters []models.Shelter
	if err := cursor.All(ctx, &shelters); err != nil {
		return nil, err
	}
	if shelters == nil {
		shelters = []models.Shelter{}
	}
	return shelters, nil
}

func (s *ShelterService) UpdateShelter(id string, req models.UpdateShelterRequest) (*models.Shelter, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	objID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return nil, err
	}

	update := bson.M{}
	if req.Name != "" {
		update["name"] = req.Name
	}
	if req.Address != "" {
		update["address"] = req.Address
	}
	if req.Capacity > 0 {
		update["capacity"] = req.Capacity
	}
	if req.Status != "" {
		update["status"] = req.Status
	}
	if req.Description != "" {
		update["description"] = req.Description
	}

	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var shelter models.Shelter
	err = s.shelters.FindOneAndUpdate(ctx, bson.M{"_id": objID}, bson.M{"$set": update}, opts).Decode(&shelter)
	if err != nil {
		return nil, err
	}
	return &shelter, nil
}

func (s *ShelterService) BookBed(shelterId, userId, userName string) (*models.Booking, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	shelterObjID, err := primitive.ObjectIDFromHex(shelterId)
	if err != nil {
		return nil, err
	}
	userObjID, err := primitive.ObjectIDFromHex(userId)
	if err != nil {
		return nil, err
	}

	// Check shelter has available beds
	var shelter models.Shelter
	err = s.shelters.FindOne(ctx, bson.M{"_id": shelterObjID}).Decode(&shelter)
	if err != nil {
		return nil, err
	}

	if shelter.BookedBeds >= shelter.Capacity {
		return nil, errors.New("no beds available in this shelter")
	}

	// Create booking
	booking := models.Booking{
		ShelterID:   shelterObjID,
		ShelterName: shelter.Name,
		UserID:      userObjID,
		UserName:    userName,
		Status:      "booked",
		BookedAt:    time.Now(),
	}

	result, err := s.bookings.InsertOne(ctx, booking)
	if err != nil {
		return nil, err
	}

	// Increment booked beds
	s.shelters.UpdateOne(ctx, bson.M{"_id": shelterObjID}, bson.M{"$inc": bson.M{"bookedBeds": 1}})

	booking.ID = result.InsertedID.(primitive.ObjectID)
	return &booking, nil
}

func (s *ShelterService) CancelBooking(bookingId string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	objID, err := primitive.ObjectIDFromHex(bookingId)
	if err != nil {
		return err
	}

	// Get booking to find shelter
	var booking models.Booking
	err = s.bookings.FindOne(ctx, bson.M{"_id": objID}).Decode(&booking)
	if err != nil {
		return err
	}

	// Update booking status
	s.bookings.UpdateOne(ctx, bson.M{"_id": objID}, bson.M{"$set": bson.M{"status": "cancelled"}})

	// Decrement booked beds
	s.shelters.UpdateOne(ctx, bson.M{"_id": booking.ShelterID}, bson.M{"$inc": bson.M{"bookedBeds": -1}})

	return nil
}

func (s *ShelterService) GetBookingsByShelter(shelterId string) ([]models.Booking, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	objID, err := primitive.ObjectIDFromHex(shelterId)
	if err != nil {
		return nil, err
	}

	cursor, err := s.bookings.Find(ctx, bson.M{"shelterId": objID, "status": "booked"})
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var bookings []models.Booking
	if err := cursor.All(ctx, &bookings); err != nil {
		return nil, err
	}
	if bookings == nil {
		bookings = []models.Booking{}
	}
	return bookings, nil
}

func (s *ShelterService) GetBookingsByUser(userId string) ([]models.Booking, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	objID, err := primitive.ObjectIDFromHex(userId)
	if err != nil {
		return nil, err
	}

	cursor, err := s.bookings.Find(ctx, bson.M{"userId": objID, "status": "booked"})
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var bookings []models.Booking
	if err := cursor.All(ctx, &bookings); err != nil {
		return nil, err
	}
	if bookings == nil {
		bookings = []models.Booking{}
	}
	return bookings, nil
}
