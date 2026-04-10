package services

import (
	"context"
	"errors"
	"time"

	"rapidsos-backend/internal/models"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"golang.org/x/crypto/bcrypt"
)

var (
	ErrInvalidSecurityCode = errors.New("invalid security code")
	ErrEmailExists         = errors.New("email already registered")
	ErrInvalidCredentials  = errors.New("invalid email or password")
	ErrUserNotFound        = errors.New("user not found")
)

// Security codes
const (
	AdminSecurityCode     = "admin123"
	ResponderSecurityCode = "responder123"
)

type AuthService struct {
	users *mongo.Collection
}

func NewAuthService(db *mongo.Database) *AuthService {
	return &AuthService{
		users: db.Collection("users"),
	}
}

func (s *AuthService) Signup(name, email, password, role, securityCode string) (*models.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	// Validate security code for admin/responder
	switch role {
	case "admin":
		if securityCode != AdminSecurityCode {
			return nil, ErrInvalidSecurityCode
		}
	case "responder":
		if securityCode != ResponderSecurityCode {
			return nil, ErrInvalidSecurityCode
		}
	case "user":
		// No security code needed for users
	default:
		return nil, errors.New("invalid role")
	}

	// Check if email already exists
	var existing models.User
	err := s.users.FindOne(ctx, bson.M{"email": email}).Decode(&existing)
	if err == nil {
		return nil, ErrEmailExists
	}

	// Hash password
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	user := models.User{
		Name:       name,
		Email:      email,
		Password:   string(hashedPassword),
		Role:       role,
		Location:   models.GeoLocation{Type: "Point", Coordinates: []float64{0, 0}},
		Online:     true,
		IsVerified: true,
		CreatedAt:  time.Now(),
	}

	result, err := s.users.InsertOne(ctx, user)
	if err != nil {
		return nil, err
	}

	user.ID = result.InsertedID.(primitive.ObjectID)
	user.Password = "" // Never return password
	return &user, nil
}

func (s *AuthService) Login(email, password string) (*models.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	var user models.User
	err := s.users.FindOne(ctx, bson.M{"email": email}).Decode(&user)
	if err != nil {
		if err == mongo.ErrNoDocuments {
			return nil, ErrInvalidCredentials
		}
		return nil, err
	}

	// Verify password
	err = bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(password))
	if err != nil {
		return nil, ErrInvalidCredentials
	}

	// Update online status
	s.users.UpdateOne(ctx, bson.M{"_id": user.ID}, bson.M{"$set": bson.M{"online": true}})

	user.Password = "" // Never return password
	return &user, nil
}
