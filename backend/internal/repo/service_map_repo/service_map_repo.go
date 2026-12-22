package service_map_repo

import (
	"slices"
	"sync"
	"time"

	"gorm.io/gorm/clause"

	"pingwise/common/custom"
	"pingwise/internal/models"
	"pingwise/internal/repo"
)

// ServiceMapRepo stores the connections between services and their places on the map
type ServiceMapRepo struct {
	*repo.BaseRepo
}

var (
	serviceMapRepo     *ServiceMapRepo
	serviceMapRepoOnce sync.Once
)

func GetServiceMapRepo() *ServiceMapRepo {
	serviceMapRepoOnce.Do(func() {
		serviceMapRepo = &ServiceMapRepo{
			BaseRepo: repo.GetBaseRepo(),
		}
	})
	return serviceMapRepo
}

func (r *ServiceMapRepo) ListNodes(ctx custom.Context, orgId string) ([]models.ServiceMapNode, *repo.RepoErr) {
	nodes := []models.ServiceMapNode{}
	if err := r.GetDb(ctx).Where("org_id = ?", orgId).Find(&nodes).Error; err != nil {
		return nil, repo.HandleErr(err)
	}
	return nodes, nil
}

func (r *ServiceMapRepo) ListDependencies(ctx custom.Context, orgId string) ([]models.ServiceDependency, *repo.RepoErr) {
	dependencies := []models.ServiceDependency{}
	if err := r.GetDb(ctx).Where("org_id = ?", orgId).Order("created_at").Find(&dependencies).Error; err != nil {
		return nil, repo.HandleErr(err)
	}
	return dependencies, nil
}

// CreateNode gives a new service the colour the org uses least, so neighbours look different
func (r *ServiceMapRepo) CreateNode(ctx custom.Context, serviceId, orgId string) *repo.RepoErr {
	var counts []struct {
		Color string
		Total int
	}
	err := r.GetDb(ctx).Model(&models.ServiceMapNode{}).Select("color, count(*) AS total").
		Where("org_id = ?", orgId).Group("color").Scan(&counts).Error
	if err != nil {
		return repo.HandleErr(err)
	}
	used := map[string]int{}
	for _, count := range counts {
		used[count.Color] = count.Total
	}
	color := models.MapColors[0]
	for _, candidate := range models.MapColors {
		if used[candidate] < used[color] {
			color = candidate
		}
	}
	node := &models.ServiceMapNode{ServiceId: serviceId, OrgId: orgId, Color: color}
	if err := r.GetDb(ctx).Create(node).Error; err != nil {
		return repo.HandleErr(err)
	}
	return nil
}

// UpdateNode changes only the values that are not nil. A service that no longer exists is skipped.
func (r *ServiceMapRepo) UpdateNode(ctx custom.Context, serviceId, orgId string, x, y *float64, color *string) *repo.RepoErr {
	updates := map[string]any{"updated_at": time.Now()}
	if x != nil {
		updates["x"] = *x
	}
	if y != nil {
		updates["y"] = *y
	}
	if color != nil {
		updates["color"] = *color
	}
	err := r.GetDb(ctx).Model(&models.ServiceMapNode{}).
		Where("service_id = ? AND org_id = ?", serviceId, orgId).Updates(updates).Error
	if err != nil {
		return repo.HandleErr(err)
	}
	return nil
}

// ListDependents returns the active services that depend on a service, directly or through others
func (r *ServiceMapRepo) ListDependents(ctx custom.Context, serviceId, orgId string) ([]models.Service, *repo.RepoErr) {
	dependencies, repoErr := r.ListDependencies(ctx, orgId)
	if repoErr != nil {
		return nil, repoErr
	}
	dependents := map[string][]string{}
	for _, dependency := range dependencies {
		dependents[dependency.DependsOnId] = append(dependents[dependency.DependsOnId], dependency.ServiceId)
	}
	ids := reachable(serviceId, dependents)
	if len(ids) == 0 {
		return nil, nil
	}
	var services []models.Service
	err := r.GetDb(ctx).Select("id", "name").Where("id IN ? AND org_id = ? AND is_active = ?", ids, orgId, true).
		Order("name").Find(&services).Error
	if err != nil {
		return nil, repo.HandleErr(err)
	}
	return services, nil
}

// LockOrg makes changes to an org's connections run one at a time until the transaction ends,
// so two connections added together cannot form a loop
func (r *ServiceMapRepo) LockOrg(ctx custom.Context, orgId string) *repo.RepoErr {
	err := r.GetDb(ctx).Clauses(clause.Locking{Strength: "NO KEY UPDATE"}).Select("id").
		Where("id = ?", orgId).Find(&models.Organisation{}).Error
	if err != nil {
		return repo.HandleErr(err)
	}
	return nil
}

// DependsOn tells whether a service depends on another one, directly or through others
func (r *ServiceMapRepo) DependsOn(ctx custom.Context, serviceId, dependsOnId, orgId string) (bool, *repo.RepoErr) {
	dependencies, repoErr := r.ListDependencies(ctx, orgId)
	if repoErr != nil {
		return false, repoErr
	}
	needs := map[string][]string{}
	for _, dependency := range dependencies {
		needs[dependency.ServiceId] = append(needs[dependency.ServiceId], dependency.DependsOnId)
	}
	return slices.Contains(reachable(serviceId, needs), dependsOnId), nil
}

func (r *ServiceMapRepo) CreateDependency(ctx custom.Context, dependency *models.ServiceDependency) *repo.RepoErr {
	if err := r.GetDb(ctx).Create(dependency).Error; err != nil {
		return repo.HandleErr(err)
	}
	return nil
}

func (r *ServiceMapRepo) DeleteDependency(ctx custom.Context, id, orgId string) *repo.RepoErr {
	result := r.GetDb(ctx).Where("id = ? AND org_id = ?", id, orgId).Delete(&models.ServiceDependency{})
	if result.Error != nil {
		return repo.HandleErr(result.Error)
	}
	if result.RowsAffected == 0 {
		return repo.NewRepoErr(repo.NotFound, "connection not found")
	}
	return nil
}

// RemoveService takes a deleted service and its connections off the map
func (r *ServiceMapRepo) RemoveService(ctx custom.Context, serviceId, orgId string) *repo.RepoErr {
	err := r.GetDb(ctx).Where("(service_id = ? OR depends_on_id = ?) AND org_id = ?", serviceId, serviceId, orgId).
		Delete(&models.ServiceDependency{}).Error
	if err != nil {
		return repo.HandleErr(err)
	}
	err = r.GetDb(ctx).Where("service_id = ? AND org_id = ?", serviceId, orgId).Delete(&models.ServiceMapNode{}).Error
	if err != nil {
		return repo.HandleErr(err)
	}
	return nil
}

// reachable returns every id that can be reached from start by following next, nearest first.
// Each id is visited once, and start itself is left out.
func reachable(start string, next map[string][]string) []string {
	seen := map[string]bool{start: true}
	var found []string
	queue := []string{start}
	for len(queue) > 0 {
		current := queue[0]
		queue = queue[1:]
		for _, id := range next[current] {
			if !seen[id] {
				seen[id] = true
				found = append(found, id)
				queue = append(queue, id)
			}
		}
	}
	return found
}
