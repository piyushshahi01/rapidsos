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

type ReportService struct {
	collection *mongo.Collection
	classifier *Classifier
}

func NewReportService(db *mongo.Database, classifier *Classifier) *ReportService {
	return &ReportService{
		collection: db.Collection("reports"),
		classifier: classifier,
	}
}

// CreateReport creates a new emergency report with AI classification
func (s *ReportService) CreateReport(req models.CreateReportRequest) (*models.Report, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	// AI Classification
	classification := s.classifier.Classify(req.Description)

	var reporterID primitive.ObjectID
	if req.ReporterID != "" {
		var err error
		reporterID, err = primitive.ObjectIDFromHex(req.ReporterID)
		if err != nil {
			return nil, fmt.Errorf("invalid reporter ID: %w", err)
		}
	} else {
		reporterID = primitive.NewObjectID()
	}

	now := time.Now()
	report := models.Report{
		Type:        classification.Type,
		Priority:    classification.Priority,
		Description: req.Description,
		ImageURL:    req.ImageURL,
		AudioURL:    req.AudioURL,
		Location: models.GeoLocation{
			Type:        "Point",
			Coordinates: []float64{req.Longitude, req.Latitude},
		},
		Status:       "Pending",
		ReporterID:   reporterID,
		ReporterName: req.ReporterName,
		CreatedAt:    now,
		UpdatedAt:    now,
	}

	result, err := s.collection.InsertOne(ctx, report)
	if err != nil {
		return nil, fmt.Errorf("failed to insert report: %w", err)
	}

	report.ID = result.InsertedID.(primitive.ObjectID)
	return &report, nil
}

// GetAllReports returns all reports, optionally filtered
func (s *ReportService) GetAllReports(status, reportType string) ([]models.Report, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	filter := bson.M{}
	if status != "" {
		filter["status"] = status
	}
	if reportType != "" {
		filter["type"] = reportType
	}

	opts := options.Find().SetSort(bson.D{{Key: "createdAt", Value: -1}})
	cursor, err := s.collection.Find(ctx, filter, opts)
	if err != nil {
		return nil, fmt.Errorf("failed to find reports: %w", err)
	}
	defer cursor.Close(ctx)

	var reports []models.Report
	if err := cursor.All(ctx, &reports); err != nil {
		return nil, fmt.Errorf("failed to decode reports: %w", err)
	}

	if reports == nil {
		reports = []models.Report{}
	}

	return reports, nil
}

// GetReportByID returns a single report
func (s *ReportService) GetReportByID(id string) (*models.Report, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	objID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return nil, fmt.Errorf("invalid report ID: %w", err)
	}

	var report models.Report
	err = s.collection.FindOne(ctx, bson.M{"_id": objID}).Decode(&report)
	if err != nil {
		return nil, fmt.Errorf("report not found: %w", err)
	}

	return &report, nil
}

// GetNearbyReports returns reports within a radius (in meters)
func (s *ReportService) GetNearbyReports(lng, lat, radiusMeters float64) ([]models.Report, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	filter := bson.M{
		"location": bson.M{
			"$near": bson.M{
				"$geometry": bson.M{
					"type":        "Point",
					"coordinates": []float64{lng, lat},
				},
				"$maxDistance": radiusMeters,
			},
		},
		"status": bson.M{"$in": []string{"Pending", "Assigned"}},
	}

	cursor, err := s.collection.Find(ctx, filter)
	if err != nil {
		return nil, fmt.Errorf("failed to find nearby reports: %w", err)
	}
	defer cursor.Close(ctx)

	var reports []models.Report
	if err := cursor.All(ctx, &reports); err != nil {
		return nil, fmt.Errorf("failed to decode reports: %w", err)
	}

	if reports == nil {
		reports = []models.Report{}
	}

	return reports, nil
}

// GetReportsByReporter returns all reports for a specific user
func (s *ReportService) GetReportsByReporter(reporterID string) ([]models.Report, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	objID, err := primitive.ObjectIDFromHex(reporterID)
	if err != nil {
		return nil, fmt.Errorf("invalid reporter ID: %w", err)
	}

	opts := options.Find().SetSort(bson.D{{Key: "createdAt", Value: -1}})
	cursor, err := s.collection.Find(ctx, bson.M{"reporterId": objID}, opts)
	if err != nil {
		return nil, fmt.Errorf("failed to find reports: %w", err)
	}
	defer cursor.Close(ctx)

	var reports []models.Report
	if err := cursor.All(ctx, &reports); err != nil {
		return nil, fmt.Errorf("failed to decode reports: %w", err)
	}

	if reports == nil {
		reports = []models.Report{}
	}

	return reports, nil
}

// AcceptReport assigns a responder to a report
func (s *ReportService) AcceptReport(reportID string, req models.AcceptReportRequest) (*models.Report, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	objID, err := primitive.ObjectIDFromHex(reportID)
	if err != nil {
		return nil, fmt.Errorf("invalid report ID: %w", err)
	}

	responderID, err := primitive.ObjectIDFromHex(req.ResponderID)
	if err != nil {
		return nil, fmt.Errorf("invalid responder ID: %w", err)
	}

	update := bson.M{
		"$set": bson.M{
			"status":            "Assigned",
			"assignedResponder": responderID,
			"responderName":     req.ResponderName,
			"updatedAt":         time.Now(),
		},
	}

	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var report models.Report
	err = s.collection.FindOneAndUpdate(ctx, bson.M{"_id": objID}, update, opts).Decode(&report)
	if err != nil {
		return nil, fmt.Errorf("failed to accept report: %w", err)
	}

	return &report, nil
}

// UpdateStatus updates the status of a report
func (s *ReportService) UpdateStatus(reportID, status string) (*models.Report, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	objID, err := primitive.ObjectIDFromHex(reportID)
	if err != nil {
		return nil, fmt.Errorf("invalid report ID: %w", err)
	}

	updateFields := bson.M{
		"status":    status,
		"updatedAt": time.Now(),
	}

	if status == "Completed" {
		now := time.Now()
		updateFields["completedAt"] = now
	}

	update := bson.M{"$set": updateFields}

	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var report models.Report
	err = s.collection.FindOneAndUpdate(ctx, bson.M{"_id": objID}, update, opts).Decode(&report)
	if err != nil {
		return nil, fmt.Errorf("failed to update status: %w", err)
	}

	return &report, nil
}

// OverrideAssignment allows admin to reassign a responder
func (s *ReportService) OverrideAssignment(reportID, responderID, responderName string) (*models.Report, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	objID, err := primitive.ObjectIDFromHex(reportID)
	if err != nil {
		return nil, fmt.Errorf("invalid report ID: %w", err)
	}

	rID, err := primitive.ObjectIDFromHex(responderID)
	if err != nil {
		return nil, fmt.Errorf("invalid responder ID: %w", err)
	}

	update := bson.M{
		"$set": bson.M{
			"assignedResponder": rID,
			"responderName":     responderName,
			"status":            "Assigned",
			"updatedAt":         time.Now(),
		},
	}

	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var report models.Report
	err = s.collection.FindOneAndUpdate(ctx, bson.M{"_id": objID}, update, opts).Decode(&report)
	if err != nil {
		return nil, fmt.Errorf("failed to override assignment: %w", err)
	}

	return &report, nil
}

// GetAnalytics returns basic analytics data
func (s *ReportService) GetAnalytics() (map[string]interface{}, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	// Count by status
	statusPipeline := mongo.Pipeline{
		{{Key: "$group", Value: bson.M{"_id": "$status", "count": bson.M{"$sum": 1}}}},
	}
	statusCursor, err := s.collection.Aggregate(ctx, statusPipeline)
	if err != nil {
		return nil, err
	}
	var statusResults []bson.M
	statusCursor.All(ctx, &statusResults)

	// Count by type
	typePipeline := mongo.Pipeline{
		{{Key: "$group", Value: bson.M{"_id": "$type", "count": bson.M{"$sum": 1}}}},
	}
	typeCursor, err := s.collection.Aggregate(ctx, typePipeline)
	if err != nil {
		return nil, err
	}
	var typeResults []bson.M
	typeCursor.All(ctx, &typeResults)

	// Total count
	total, _ := s.collection.CountDocuments(ctx, bson.M{})

	// Average response time for completed reports
	avgPipeline := mongo.Pipeline{
		{{Key: "$match", Value: bson.M{"status": "Completed", "completedAt": bson.M{"$exists": true}}}},
		{{Key: "$project", Value: bson.M{
			"responseTime": bson.M{"$subtract": []string{"$completedAt", "$createdAt"}},
		}}},
		{{Key: "$group", Value: bson.M{
			"_id":             nil,
			"avgResponseTime": bson.M{"$avg": "$responseTime"},
		}}},
	}
	avgCursor, err := s.collection.Aggregate(ctx, avgPipeline)
	if err != nil {
		return nil, err
	}
	var avgResults []bson.M
	avgCursor.All(ctx, &avgResults)

	avgResponseTime := 0.0
	if len(avgResults) > 0 {
		if val, ok := avgResults[0]["avgResponseTime"].(float64); ok {
			avgResponseTime = val / 60000 // Convert ms to minutes
		}
	}

	return map[string]interface{}{
		"total":           total,
		"byStatus":        statusResults,
		"byType":          typeResults,
		"avgResponseTime": avgResponseTime,
	}, nil
}
