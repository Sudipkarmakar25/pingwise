package models

import "time"

// MapColors are the colours a service can have on the map, in the order they are handed out
var MapColors = []string{"blue", "pink", "cyan", "violet", "brown", "indigo", "fuchsia", "slate"}

// ServiceMapNode is a service's place and colour on the service map. X and Y are nil until
// someone arranges the map.
type ServiceMapNode struct {
	ServiceId string    `json:"service_id" gorm:"primaryKey"`
	OrgId     string    `json:"-"`
	X         *float64  `json:"x"`
	Y         *float64  `json:"y"`
	Color     string    `json:"color"`
	UpdatedAt time.Time `json:"-"`
}

func (ServiceMapNode) TableName() string { return "service_map_nodes" }
