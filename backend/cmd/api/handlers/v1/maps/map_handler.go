package maps

import (
	"net/http"

	"github.com/labstack/echo/v4"

	"pingwise/cmd/api/response"
	"pingwise/common/echo_ctx"
	"pingwise/internal/service"
	"pingwise/internal/service/map_service"
)

// MapHandler struct to handle the service map: connections between services and their layout
type MapHandler struct {
	mapService map_service.Api
}

var mapHandler *MapHandler

func GetMapHandler() *MapHandler {
	if mapHandler == nil {
		mapHandler = &MapHandler{mapService: map_service.GetMapService()}
	}
	return mapHandler
}

func (h *MapHandler) GetMap(ctx echo.Context) error {
	customCtx := echo_ctx.GetCustomCtx(ctx)
	res, serviceErr := h.mapService.GetMap(customCtx)
	if serviceErr != nil {
		return ctx.JSON(serviceErr.StatusCode, response.NewErrorResponse(serviceErr))
	}
	return response.NewSuccessfulResponse(ctx, res, http.StatusOK)
}

// CreateDependency connects a service to one it depends on
func (h *MapHandler) CreateDependency(ctx echo.Context) error {
	customCtx := echo_ctx.GetCustomCtx(ctx)
	var req map_service.CreateDependencyRequest
	if err := ctx.Bind(&req); err != nil {
		return ctx.JSON(http.StatusBadRequest, response.NewErrorResponse(
			service.NewError(service.InvalidPayload, http.StatusBadRequest)))
	}
	if err := ctx.Validate(&req); err != nil {
		return ctx.JSON(http.StatusBadRequest, response.NewErrorResponse(service.NewValidationError(err, req)))
	}
	res, serviceErr := h.mapService.CreateDependency(customCtx, &req)
	if serviceErr != nil {
		return ctx.JSON(serviceErr.StatusCode, response.NewErrorResponse(serviceErr))
	}
	return response.NewSuccessfulResponse(ctx, res, http.StatusCreated)
}

func (h *MapHandler) DeleteDependency(ctx echo.Context) error {
	customCtx := echo_ctx.GetCustomCtx(ctx)
	var req map_service.DependencyIdRequest
	if err := ctx.Bind(&req); err != nil {
		return ctx.JSON(http.StatusBadRequest, response.NewErrorResponse(
			service.NewError(service.InvalidPayload, http.StatusBadRequest)))
	}
	if err := ctx.Validate(&req); err != nil {
		return ctx.JSON(http.StatusBadRequest, response.NewErrorResponse(service.NewValidationError(err, req)))
	}
	if serviceErr := h.mapService.DeleteDependency(customCtx, &req); serviceErr != nil {
		return ctx.JSON(serviceErr.StatusCode, response.NewErrorResponse(serviceErr))
	}
	return response.NewSuccessfulResponse(ctx, map[string]string{"message": "connection removed"}, http.StatusOK)
}

// UpdateNodes saves where services sit on the map, and their colours
func (h *MapHandler) UpdateNodes(ctx echo.Context) error {
	customCtx := echo_ctx.GetCustomCtx(ctx)
	var req map_service.UpdateNodesRequest
	if err := ctx.Bind(&req); err != nil {
		return ctx.JSON(http.StatusBadRequest, response.NewErrorResponse(
			service.NewError(service.InvalidPayload, http.StatusBadRequest)))
	}
	if err := ctx.Validate(&req); err != nil {
		return ctx.JSON(http.StatusBadRequest, response.NewErrorResponse(service.NewValidationError(err, req)))
	}
	if serviceErr := h.mapService.UpdateNodes(customCtx, &req); serviceErr != nil {
		return ctx.JSON(serviceErr.StatusCode, response.NewErrorResponse(serviceErr))
	}
	return response.NewSuccessfulResponse(ctx, map[string]string{"message": "map saved"}, http.StatusOK)
}
