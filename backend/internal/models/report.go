package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

type Report struct {
	ID                primitive.ObjectID  `bson:"_id,omitempty" json:"id"`
	Type              string              `bson:"type" json:"type"`                                       // Fire, Medical, Accident, Other
	Priority          string              `bson:"priority" json:"priority"`                               // High, Medium, Low
	Description       string              `bson:"description" json:"description"`
	ImageURL          string              `bson:"imageUrl,omitempty" json:"imageUrl"`
	AudioURL          string              `bson:"audioUrl,omitempty" json:"audioUrl"`
	Location          GeoLocation         `bson:"location" json:"location"`
	Status            string              `bson:"status" json:"status"`                                   // Pending, Assigned, OnTheWay, Completed
	AssignedResponder *primitive.ObjectID  `bson:"assignedResponder,omitempty" json:"assignedResponder"`
	ResponderName     string              `bson:"responderName,omitempty" json:"responderName"`
	ReporterID        primitive.ObjectID  `bson:"reporterId" json:"reporterId"`
	ReporterName      string              `bson:"reporterName,omitempty" json:"reporterName"`
	CreatedAt         time.Time           `bson:"createdAt" json:"createdAt"`
	UpdatedAt         time.Time           `bson:"updatedAt" json:"updatedAt"`
	CompletedAt       *time.Time          `bson:"completedAt,omitempty" json:"completedAt"`
}

// CreateReportRequest is the request body for creating a report
type CreateReportRequest struct {
	Description string  `json:"description" binding:"required"`
	Latitude    float64 `json:"latitude" binding:"required"`
	Longitude   float64 `json:"longitude" binding:"required"`
	ReporterID  string  `json:"reporterId" binding:"required"`
	ReporterName string `json:"reporterName"`
	ImageURL    string  `json:"imageUrl"`
	AudioURL    string  `json:"audioUrl"`
}

// UpdateStatusRequest for updating report status
type UpdateStatusRequest struct {
	Status string `json:"status" binding:"required"`
}

// AcceptReportRequest for responder accepting a report
type AcceptReportRequest struct {
	ResponderID   string `json:"responderId" binding:"required"`
	ResponderName string `json:"responderName"`
}
