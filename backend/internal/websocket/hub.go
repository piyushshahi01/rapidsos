package websocket

import (
	"encoding/json"
	"log"
	"sync"
)

// Message types for WebSocket communication
type WSMessage struct {
	Type    string      `json:"type"`
	Payload interface{} `json:"payload"`
}

// Hub maintains the set of active clients and broadcasts messages
type Hub struct {
	// Registered clients by role
	clients    map[*Client]bool
	rooms      map[string]map[*Client]bool
	broadcast  chan WSMessage
	register   chan *Client
	unregister chan *Client
	mu         sync.RWMutex
}

func NewHub() *Hub {
	return &Hub{
		clients:    make(map[*Client]bool),
		rooms:      make(map[string]map[*Client]bool),
		broadcast:  make(chan WSMessage, 256),
		register:   make(chan *Client),
		unregister: make(chan *Client),
	}
}

func (h *Hub) Run() {
	for {
		select {
		case client := <-h.register:
			h.mu.Lock()
			h.clients[client] = true
			// Join room based on role
			if client.Role != "" {
				if h.rooms[client.Role] == nil {
					h.rooms[client.Role] = make(map[*Client]bool)
				}
				h.rooms[client.Role][client] = true
			}
			// Join personal room
			if client.UserID != "" {
				room := "user-" + client.UserID
				if h.rooms[room] == nil {
					h.rooms[room] = make(map[*Client]bool)
				}
				h.rooms[room][client] = true
			}
			h.mu.Unlock()
			log.Printf("🔌 Client connected: role=%s, userID=%s (total: %d)", client.Role, client.UserID, len(h.clients))

		case client := <-h.unregister:
			h.mu.Lock()
			if _, ok := h.clients[client]; ok {
				delete(h.clients, client)
				// Remove from rooms
				for room := range h.rooms {
					delete(h.rooms[room], client)
				}
				close(client.Send)
			}
			h.mu.Unlock()
			log.Printf("🔌 Client disconnected (total: %d)", len(h.clients))

		case message := <-h.broadcast:
			h.mu.RLock()
			data, _ := json.Marshal(message)
			for client := range h.clients {
				select {
				case client.Send <- data:
				default:
					close(client.Send)
					delete(h.clients, client)
				}
			}
			h.mu.RUnlock()
		}
	}
}

// BroadcastToAll sends a message to all connected clients
func (h *Hub) BroadcastToAll(msg WSMessage) {
	h.broadcast <- msg
}

// BroadcastToRoom sends a message to all clients in a specific room
func (h *Hub) BroadcastToRoom(room string, msg WSMessage) {
	h.mu.RLock()
	defer h.mu.RUnlock()

	data, err := json.Marshal(msg)
	if err != nil {
		log.Printf("Error marshaling message: %v", err)
		return
	}

	if clients, ok := h.rooms[room]; ok {
		for client := range clients {
			select {
			case client.Send <- data:
			default:
				close(client.Send)
				delete(h.clients, client)
			}
		}
	}
}

// NotifyNewEmergency sends alert to responders and admin
func (h *Hub) NotifyNewEmergency(report interface{}) {
	msg := WSMessage{
		Type:    "NEW_EMERGENCY",
		Payload: report,
	}
	h.BroadcastToRoom("responder", msg)
	h.BroadcastToRoom("admin", msg)
}

// NotifyStatusUpdate sends status update to relevant parties
func (h *Hub) NotifyStatusUpdate(report interface{}, reporterID string) {
	msg := WSMessage{
		Type:    "STATUS_UPDATE",
		Payload: report,
	}
	// Notify the reporter
	h.BroadcastToRoom("user-"+reporterID, msg)
	// Notify admins
	h.BroadcastToRoom("admin", msg)
	// Notify all responders
	h.BroadcastToRoom("responder", msg)
}

// NotifyLocationUpdate broadcasts location update
func (h *Hub) NotifyLocationUpdate(userID string, lng, lat float64) {
	msg := WSMessage{
		Type: "LOCATION_UPDATE",
		Payload: map[string]interface{}{
			"userId":    userID,
			"longitude": lng,
			"latitude":  lat,
		},
	}
	h.BroadcastToAll(msg)
}
