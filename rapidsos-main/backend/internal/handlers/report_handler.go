package handlers

import (
	"net/http"
	"strconv"

	"rapidsos-backend/internal/models"
	"rapidsos-backend/internal/services"
	ws "rapidsos-backend/internal/websocket"

	"github.com/gin-gonic/gin"
)

type ReportHandler struct {
	service *services.ReportService
	hub     *ws.Hub
}

func NewReportHandler(service *services.ReportService, hub *ws.Hub) *ReportHandler {
	return &ReportHandler{service: service, hub: hub}
}

// CreateReport POST /api/report
func (h *ReportHandler) CreateReport(c *gin.Context) {
	var req models.CreateReportRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	report, err := h.service.CreateReport(req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Notify responders and admin via WebSocket
	h.hub.NotifyNewEmergency(report)

	c.JSON(http.StatusCreated, report)
}

// GetAllReports GET /api/reports
func (h *ReportHandler) GetAllReports(c *gin.Context) {
	status := c.Query("status")
	reportType := c.Query("type")

	reports, err := h.service.GetAllReports(status, reportType)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, reports)
}

// GetReportByID GET /api/reports/:id
func (h *ReportHandler) GetReportByID(c *gin.Context) {
	id := c.Param("id")

	report, err := h.service.GetReportByID(id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, report)
}

// GetNearbyReports GET /api/reports/nearby
func (h *ReportHandler) GetNearbyReports(c *gin.Context) {
	lngStr := c.Query("lng")
	latStr := c.Query("lat")
	radiusStr := c.DefaultQuery("radius", "50000") // Default 50km

	lng, err := strconv.ParseFloat(lngStr, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid longitude"})
		return
	}

	lat, err := strconv.ParseFloat(latStr, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid latitude"})
		return
	}

	radius, err := strconv.ParseFloat(radiusStr, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid radius"})
		return
	}

	reports, err := h.service.GetNearbyReports(lng, lat, radius)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, reports)
}

// GetReportsByReporter GET /api/reports/user/:userId
func (h *ReportHandler) GetReportsByReporter(c *gin.Context) {
	userID := c.Param("userId")

	reports, err := h.service.GetReportsByReporter(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, reports)
}

// AcceptReport POST /api/reports/:id/accept
func (h *ReportHandler) AcceptReport(c *gin.Context) {
	id := c.Param("id")

	var req models.AcceptReportRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	report, err := h.service.AcceptReport(id, req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Notify status update via WebSocket
	h.hub.NotifyStatusUpdate(report, report.ReporterID.Hex())

	c.JSON(http.StatusOK, report)
}

// UpdateStatus PUT /api/reports/:id/status
func (h *ReportHandler) UpdateStatus(c *gin.Context) {
	id := c.Param("id")

	var req models.UpdateStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	report, err := h.service.UpdateStatus(id, req.Status)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Notify status update via WebSocket
	h.hub.NotifyStatusUpdate(report, report.ReporterID.Hex())

	c.JSON(http.StatusOK, report)
}

// OverrideAssignment PUT /api/reports/:id/assign
func (h *ReportHandler) OverrideAssignment(c *gin.Context) {
	id := c.Param("id")

	var req struct {
		ResponderID   string `json:"responderId" binding:"required"`
		ResponderName string `json:"responderName"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	report, err := h.service.OverrideAssignment(id, req.ResponderID, req.ResponderName)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	h.hub.NotifyStatusUpdate(report, report.ReporterID.Hex())

	c.JSON(http.StatusOK, report)
}

// GetAnalytics GET /api/analytics
func (h *ReportHandler) GetAnalytics(c *gin.Context) {
	analytics, err := h.service.GetAnalytics()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, analytics)
}
