package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

type Shelter struct {
	ID          primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	Name        string             `bson:"name" json:"name"`
	Address     string             `bson:"address" json:"address"`
	Location    GeoLocation        `bson:"location" json:"location"`
	Capacity    int                `bson:"capacity" json:"capacity"`
	BookedBeds  int                `bson:"bookedBeds" json:"bookedBeds"`
	Status      string             `bson:"status" json:"status"` // active, inactive
	Description string             `bson:"description" json:"description"`
	CreatedBy   string             `bson:"createdBy" json:"createdBy"`
	CreatedAt   time.Time          `bson:"createdAt" json:"createdAt"`
}

type Booking struct {
	ID        primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	ShelterID primitive.ObjectID `bson:"shelterId" json:"shelterId"`
	ShelterName string           `bson:"shelterName" json:"shelterName"`
	UserID    primitive.ObjectID `bson:"userId" json:"userId"`
	UserName  string             `bson:"userName" json:"userName"`
	Status    string             `bson:"status" json:"status"` // booked, cancelled, completed
	BookedAt  time.Time          `bson:"bookedAt" json:"bookedAt"`
}

// Request DTOs
type CreateShelterRequest struct {
	Name        string  `json:"name" binding:"required"`
	Address     string  `json:"address" binding:"required"`
	Latitude    float64 `json:"latitude" binding:"required"`
	Longitude   float64 `json:"longitude" binding:"required"`
	Capacity    int     `json:"capacity" binding:"required"`
	Description string  `json:"description"`
}

type UpdateShelterRequest struct {
	Name        string `json:"name"`
	Address     string `json:"address"`
	Capacity    int    `json:"capacity"`
	Status      string `json:"status"`
	Description string `json:"description"`
}

type BookBedRequest struct {
	UserID   string `json:"userId" binding:"required"`
	UserName string `json:"userName" binding:"required"`
}
