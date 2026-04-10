package services

import (
	"context"
	"fmt"
	"time"

	"rapidsos-backend/internal/models"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

type UserService struct {
	collection *mongo.Collection
}

func NewUserService(db *mongo.Database) *UserService {
	return &UserService{
		collection: db.Collection("users"),
	}
}

// CreateUser creates a new user
func (s *UserService) CreateUser(user models.User) (*models.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	user.CreatedAt = time.Now()
	if user.Location.Type == "" {
		user.Location.Type = "Point"
		user.Location.Coordinates = []float64{0, 0}
	}

	result, err := s.collection.InsertOne(ctx, user)
	if err != nil {
		return nil, fmt.Errorf("failed to create user: %w", err)
	}

	user.ID = result.InsertedID.(primitive.ObjectID)
	return &user, nil
}

// GetUserByID returns a user by ID
func (s *UserService) GetUserByID(id string) (*models.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	objID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return nil, fmt.Errorf("invalid user ID: %w", err)
	}

	var user models.User
	err = s.collection.FindOne(ctx, bson.M{"_id": objID}).Decode(&user)
	if err != nil {
		return nil, fmt.Errorf("user not found: %w", err)
	}

	return &user, nil
}

// GetUsersByRole returns all users with a specific role
func (s *UserService) GetUsersByRole(role string) ([]models.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	cursor, err := s.collection.Find(ctx, bson.M{"role": role})
	if err != nil {
		return nil, fmt.Errorf("failed to find users: %w", err)
	}
	defer cursor.Close(ctx)

	var users []models.User
	if err := cursor.All(ctx, &users); err != nil {
		return nil, fmt.Errorf("failed to decode users: %w", err)
	}

	if users == nil {
		users = []models.User{}
	}

	return users, nil
}

// UpdateLocation updates a user's GPS location
func (s *UserService) UpdateLocation(id string, lng, lat float64) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	objID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return fmt.Errorf("invalid user ID: %w", err)
	}

	update := bson.M{
		"$set": bson.M{
			"location": models.GeoLocation{
				Type:        "Point",
				Coordinates: []float64{lng, lat},
			},
		},
	}

	_, err = s.collection.UpdateByID(ctx, objID, update)
	if err != nil {
		return fmt.Errorf("failed to update location: %w", err)
	}

	return nil
}

// FindOrCreateDemoUser finds or creates a demo user for hackathon
func (s *UserService) FindOrCreateDemoUser(name, role string) (*models.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var user models.User
	err := s.collection.FindOne(ctx, bson.M{"name": name, "role": role}).Decode(&user)
	if err == nil {
		return &user, nil
	}

	// Create new demo user
	newUser := models.User{
		Name:  name,
		Email: fmt.Sprintf("%s@rapidsos.demo", name),
		Role:  role,
		Location: models.GeoLocation{
			Type:        "Point",
			Coordinates: []float64{0, 0},
		},
		Online:    true,
		CreatedAt: time.Now(),
	}

	result, err := s.collection.InsertOne(ctx, newUser)
	if err != nil {
		return nil, fmt.Errorf("failed to create demo user: %w", err)
	}

	newUser.ID = result.InsertedID.(primitive.ObjectID)
	return &newUser, nil
}

// GetNearbyResponders finds responders near a location
func (s *UserService) GetNearbyResponders(lng, lat, radiusMeters float64) ([]models.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	filter := bson.M{
		"role":   "responder",
		"online": true,
		"location": bson.M{
			"$near": bson.M{
				"$geometry": bson.M{
					"type":        "Point",
					"coordinates": []float64{lng, lat},
				},
				"$maxDistance": radiusMeters,
			},
		},
	}

	opts := options.Find().SetLimit(20)
	cursor, err := s.collection.Find(ctx, filter, opts)
	if err != nil {
		return nil, fmt.Errorf("failed to find nearby responders: %w", err)
	}
	defer cursor.Close(ctx)

	var users []models.User
	if err := cursor.All(ctx, &users); err != nil {
		return nil, fmt.Errorf("failed to decode users: %w", err)
	}

	if users == nil {
		users = []models.User{}
	}

	return users, nil
}
