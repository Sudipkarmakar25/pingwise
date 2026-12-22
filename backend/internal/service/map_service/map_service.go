package map_service

import (
	"net/http"
	"sync"

	"pingwise/common/custom"
	"pingwise/common/database"
	"pingwise/internal/models"
	"pingwise/internal/repo"
	"pingwise/internal/repo/service_map_repo"
	"pingwise/internal/repo/service_repo"
	"pingwise/internal/service"
)

type Api interface {
	GetMap(ctx custom.Context) (*MapResponse, *service.Error)
	CreateDependency(ctx custom.Context, req *CreateDependencyRequest) (*models.ServiceDependency, *service.Error)
	DeleteDependency(ctx custom.Context, req *DependencyIdRequest) *service.Error
	UpdateNodes(ctx custom.Context, req *UpdateNodesRequest) *service.Error
}

type MapService struct {
	serviceRepo    *service_repo.ServiceRepo
	serviceMapRepo *service_map_repo.ServiceMapRepo
}

var (
	mapService     *MapService
	mapServiceOnce sync.Once
)

func GetMapService() Api {
	mapServiceOnce.Do(func() {
		mapService = &MapService{
			serviceRepo:    service_repo.GetServiceRepo(),
			serviceMapRepo: service_map_repo.GetServiceMapRepo(),
		}
	})
	return mapService
}

func (s *MapService) GetMap(ctx custom.Context) (*MapResponse, *service.Error) {
	nodes, repoErr := s.serviceMapRepo.ListNodes(ctx, ctx.GetOrgId())
	if repoErr != nil {
		return nil, service.HandleRepoErr(repoErr)
	}
	dependencies, repoErr := s.serviceMapRepo.ListDependencies(ctx, ctx.GetOrgId())
	if repoErr != nil {
		return nil, service.HandleRepoErr(repoErr)
	}
	return &MapResponse{Nodes: nodes, Dependencies: dependencies}, nil
}

// CreateDependency connects two services of the caller's org. A connection that would make a
// service depend on itself, directly or through others, is rejected.
func (s *MapService) CreateDependency(ctx custom.Context, req *CreateDependencyRequest) (*models.ServiceDependency, *service.Error) {
	if req.ServiceId == req.DependsOnId {
		return nil, service.NewError("A service can't depend on itself.", http.StatusBadRequest)
	}
	dependency := &models.ServiceDependency{
		OrgId:       ctx.GetOrgId(),
		ServiceId:   req.ServiceId,
		DependsOnId: req.DependsOnId,
		CreatedBy:   ctx.GetUserId(),
	}
	txErr := database.WithTransaction(ctx, func() error {
		if repoErr := s.serviceMapRepo.LockOrg(ctx, dependency.OrgId); repoErr != nil {
			return repoErr
		}
		for _, id := range []string{req.ServiceId, req.DependsOnId} {
			if _, repoErr := s.serviceRepo.GetByIdAndOrgId(ctx, id, dependency.OrgId); repoErr != nil {
				return repoErr
			}
		}
		loops, repoErr := s.serviceMapRepo.DependsOn(ctx, req.DependsOnId, req.ServiceId, dependency.OrgId)
		if repoErr != nil {
			return repoErr
		}
		if loops {
			return service.NewError("This connection would create a loop.", http.StatusBadRequest)
		}
		if repoErr := s.serviceMapRepo.CreateDependency(ctx, dependency); repoErr != nil {
			if repoErr.Type == repo.UniqueKeyViolation {
				return service.NewError("These services are already connected.", http.StatusConflict)
			}
			return repoErr
		}
		return nil
	})
	if txErr != nil {
		return nil, service.HandleErr(txErr)
	}
	return dependency, nil
}

func (s *MapService) DeleteDependency(ctx custom.Context, req *DependencyIdRequest) *service.Error {
	if repoErr := s.serviceMapRepo.DeleteDependency(ctx, req.Id, ctx.GetOrgId()); repoErr != nil {
		return service.HandleRepoErr(repoErr)
	}
	return nil
}

func (s *MapService) UpdateNodes(ctx custom.Context, req *UpdateNodesRequest) *service.Error {
	txErr := database.WithTransaction(ctx, func() error {
		for _, node := range req.Nodes {
			if repoErr := s.serviceMapRepo.UpdateNode(ctx, node.ServiceId, ctx.GetOrgId(), node.X, node.Y, node.Color); repoErr != nil {
				return repoErr
			}
		}
		return nil
	})
	if txErr != nil {
		return service.HandleErr(txErr)
	}
	return nil
}
