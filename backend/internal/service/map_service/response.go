package map_service

import "pingwise/internal/models"

// MapResponse holds each service's place on the map and the connections between services.
// The services themselves come from the services endpoint.
type MapResponse struct {
	Nodes        []models.ServiceMapNode    `json:"nodes"`
	Dependencies []models.ServiceDependency `json:"dependencies"`
}
