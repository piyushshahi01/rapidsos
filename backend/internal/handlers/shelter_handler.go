package handlers

import (
	"net/http"
	"strconv"

	"rapidsos-backend/internal/models"
	"rapidsos-backend/internal/services"

	"github.com/gin-gonic/gin"
)

type ShelterHandler struct {
	shelterService *services.ShelterService
}

func NewShelterHandler(shelterService *services.ShelterService) *ShelterHandler {
	return &ShelterHandler{shelterService: shelterService}
}

func (h *ShelterHandler) CreateShelter(c *gin.Context) {
	var req models.CreateShelterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Name, address, latitude, longitude, and capacity are required"})
		return
	}

	createdBy := c.Query("createdBy")
	shelter, err := h.shelterService.CreateShelter(req, createdBy)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, shelter)
}

func (h *ShelterHandler) GetAllShelters(c *gin.Context) {
	shelters, err := h.shelterService.GetAllShelters()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, shelters)
}

func (h *ShelterHandler) GetShelterByID(c *gin.Context) {
	id := c.Param("id")
	shelter, err := h.shelterService.GetShelterByID(id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Shelter not found"})
		return
	}

	c.JSON(http.StatusOK, shelter)
}

func (h *ShelterHandler) GetNearbyShelters(c *gin.Context) {
	lng, _ := strconv.ParseFloat(c.Query("lng"), 64)
	lat, _ := strconv.ParseFloat(c.Query("lat"), 64)
	radius, _ := strconv.ParseFloat(c.DefaultQuery("radius", "50000"), 64)

	shelters, err := h.shelterService.GetNearbyShelters(lng, lat, radius)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, shelters)
}

func (h *ShelterHandler) UpdateShelter(c *gin.Context) {
	id := c.Param("id")
	var req models.UpdateShelterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	shelter, err := h.shelterService.UpdateShelter(id, req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, shelter)
}

func (h *ShelterHandler) BookBed(c *gin.Context) {
	shelterId := c.Param("id")
	var req models.BookBedRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "userId and userName are required"})
		return
	}

	booking, err := h.shelterService.BookBed(shelterId, req.UserID, req.UserName)
	if err != nil {
		if err.Error() == "no beds available in this shelter" {
			c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
		} else {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		}
		return
	}

	c.JSON(http.StatusCreated, booking)
}

func (h *ShelterHandler) CancelBooking(c *gin.Context) {
	id := c.Param("id")
	if err := h.shelterService.CancelBooking(id); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Booking cancelled"})
}

func (h *ShelterHandler) GetBookingsByShelter(c *gin.Context) {
	shelterId := c.Param("id")
	bookings, err := h.shelterService.GetBookingsByShelter(shelterId)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, bookings)
}

func (h *ShelterHandler) GetBookingsByUser(c *gin.Context) {
	userId := c.Param("userId")
	bookings, err := h.shelterService.GetBookingsByUser(userId)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, bookings)
}
