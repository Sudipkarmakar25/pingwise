package map_service

// CreateDependencyRequest says that service_id depends on depends_on_id
type CreateDependencyRequest struct {
	ServiceId   string `json:"service_id" validate:"required,uuid"`
	DependsOnId string `json:"depends_on_id" validate:"required,uuid"`
}

type DependencyIdRequest struct {
	Id string `param:"id" validate:"required,uuid"`
}

// UpdateNodesRequest moves or recolours services. Values that are not sent stay as they are.
type UpdateNodesRequest struct {
	Nodes []NodeUpdate `json:"nodes" validate:"required,min=1,max=1000,dive"`
}

type NodeUpdate struct {
	ServiceId string   `json:"service_id" validate:"required,uuid"`
	X         *float64 `json:"x" validate:"omitnil,min=-1000000,max=1000000"`
	Y         *float64 `json:"y" validate:"omitnil,min=-1000000,max=1000000"`
	Color     *string  `json:"color" validate:"omitnil,oneof=blue pink cyan violet brown indigo fuchsia slate"`
}
