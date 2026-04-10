package main

import (
	"log"
	"net/http"

	"rapidsos-backend/internal/config"
	"rapidsos-backend/internal/database"
	"rapidsos-backend/internal/handlers"
	"rapidsos-backend/internal/middleware"
	"rapidsos-backend/internal/services"
	ws "rapidsos-backend/internal/websocket"

	"github.com/gin-gonic/gin"
)

func main() {
	// Load configuration
	cfg := config.Load()

	// Connect to MongoDB
	db, err := database.Connect(cfg.MongoURI)
	if err != nil {
		log.Fatalf("❌ Failed to connect to MongoDB: %v", err)
	}

	// Initialize WebSocket hub
	hub := ws.NewHub()
	go hub.Run()

	// Initialize services
	classifier := services.NewClassifier(cfg.OpenAIAPIKey)
	reportService := services.NewReportService(db, classifier)
	userService := services.NewUserService(db)
	authService := services.NewAuthService(db)
	shelterService := services.NewShelterService(db)

	// Initialize handlers
	reportHandler := handlers.NewReportHandler(reportService, hub)
	userHandler := handlers.NewUserHandler(userService)
	uploadHandler := handlers.NewUploadHandler(cfg.UploadDir)
	authHandler := handlers.NewAuthHandler(authService)
	shelterHandler := handlers.NewShelterHandler(shelterService)

	// Setup Gin router
	router := gin.Default()
	router.Use(middleware.CORSMiddleware())

	// Serve uploaded files
	router.Static("/uploads", cfg.UploadDir)

	// API Routes
	api := router.Group("/api")
	{
		// Auth
		api.POST("/auth/demo", userHandler.LoginDemo)
		api.POST("/auth/signup", authHandler.Signup)
		api.POST("/auth/login", authHandler.Login)

		// Users
		api.POST("/users", userHandler.CreateUser)
		api.GET("/users/:id", userHandler.GetUser)
		api.PUT("/users/:id/location", userHandler.UpdateLocation)
		api.GET("/users/responders", userHandler.GetResponders)

		// Reports
		api.POST("/report", reportHandler.CreateReport)
		api.GET("/reports", reportHandler.GetAllReports)
		api.GET("/reports/nearby", reportHandler.GetNearbyReports)
		api.GET("/reports/user/:userId", reportHandler.GetReportsByReporter)
		api.GET("/reports/:id", reportHandler.GetReportByID)
		api.POST("/reports/:id/accept", reportHandler.AcceptReport)
		api.PUT("/reports/:id/status", reportHandler.UpdateStatus)
		api.PUT("/reports/:id/assign", reportHandler.OverrideAssignment)

		// Analytics
		api.GET("/analytics", reportHandler.GetAnalytics)

		// Uploads
		api.POST("/upload/image", uploadHandler.UploadImage)
		api.POST("/upload/audio", uploadHandler.UploadAudio)

		// Shelters
		api.POST("/shelters", shelterHandler.CreateShelter)
		api.GET("/shelters", shelterHandler.GetAllShelters)
		api.GET("/shelters/nearby", shelterHandler.GetNearbyShelters)
		api.GET("/shelters/:id", shelterHandler.GetShelterByID)
		api.PUT("/shelters/:id", shelterHandler.UpdateShelter)
		api.POST("/shelters/:id/book", shelterHandler.BookBed)
		api.GET("/shelters/:id/bookings", shelterHandler.GetBookingsByShelter)
		api.DELETE("/bookings/:id", shelterHandler.CancelBooking)
		api.GET("/bookings/user/:userId", shelterHandler.GetBookingsByUser)
	}

	// WebSocket endpoint
	router.GET("/ws", func(c *gin.Context) {
		ws.ServeWs(hub, c.Writer, c.Request)
	})

	// Health check
	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "OK", "service": "RapidSOS Backend"})
	})

	log.Printf("🚀 RapidSOS Backend starting on port %s", cfg.Port)
	log.Printf("📡 WebSocket endpoint: ws://localhost:%s/ws", cfg.Port)
	log.Printf("🔗 API base: http://localhost:%s/api", cfg.Port)

	if err := router.Run(":" + cfg.Port); err != nil {
		log.Fatalf("❌ Failed to start server: %v", err)
	}
}
