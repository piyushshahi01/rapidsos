package database

import (
	"context"
	"fmt"
	"log"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

var DB *mongo.Database

func Connect(uri string) (*mongo.Database, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	clientOpts := options.Client().ApplyURI(uri)
	client, err := mongo.Connect(ctx, clientOpts)
	if err != nil {
		return nil, fmt.Errorf("failed to connect to MongoDB: %w", err)
	}

	err = client.Ping(ctx, nil)
	if err != nil {
		return nil, fmt.Errorf("failed to ping MongoDB: %w", err)
	}

	DB = client.Database("rapidsos")
	log.Println("✅ Connected to MongoDB - rapidsos database")

	// Create indexes
	createIndexes(ctx)

	return DB, nil
}

func createIndexes(ctx context.Context) {
	// Geospatial index on reports.location
	reportsCol := DB.Collection("reports")
	_, err := reportsCol.Indexes().CreateOne(ctx, mongo.IndexModel{
		Keys: bson.D{{Key: "location", Value: "2dsphere"}},
	})
	if err != nil {
		log.Printf("Warning: failed to create reports geospatial index: %v", err)
	}

	// Geospatial index on users.location
	usersCol := DB.Collection("users")
	_, err = usersCol.Indexes().CreateOne(ctx, mongo.IndexModel{
		Keys: bson.D{{Key: "location", Value: "2dsphere"}},
	})
	if err != nil {
		log.Printf("Warning: failed to create users geospatial index: %v", err)
	}

	// Index on reports.status
	_, err = reportsCol.Indexes().CreateOne(ctx, mongo.IndexModel{
		Keys: bson.D{{Key: "status", Value: 1}},
	})
	if err != nil {
		log.Printf("Warning: failed to create reports status index: %v", err)
	}

	log.Println("✅ MongoDB indexes created")
}
