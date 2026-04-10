package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

type GeoLocation struct {
	Type        string    `bson:"type" json:"type"`
	Coordinates []float64 `bson:"coordinates" json:"coordinates"` // [longitude, latitude]
}

type User struct {
	ID           primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	Name         string             `bson:"name" json:"name"`
	Email        string             `bson:"email" json:"email"`
	Password     string             `bson:"password,omitempty" json:"-"` // bcrypt hash, never sent to client
	Role         string             `bson:"role" json:"role"`           // user, responder, admin
	Location     GeoLocation        `bson:"location" json:"location"`
	Online       bool               `bson:"online" json:"online"`
	IsVerified   bool               `bson:"isVerified" json:"isVerified"` // signed up with security code
	CreatedAt    time.Time          `bson:"createdAt" json:"createdAt"`
}
