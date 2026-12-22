package models

import "time"

// ServiceDependency says that a service depends on another one, so it is affected when the
// other one goes down
type ServiceDependency struct {
	Id          string    `json:"id" gorm:"primaryKey;default:gen_random_uuid()"`
	OrgId       string    `json:"-"`
	ServiceId   string    `json:"service_id"`
	DependsOnId string    `json:"depends_on_id"`
	CreatedBy   string    `json:"created_by"`
	CreatedAt   time.Time `json:"created_at"`
}

func (ServiceDependency) TableName() string { return "service_dependencies" }
