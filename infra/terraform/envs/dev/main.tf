locals {
  suffix            = random_string.suffix.result
  location_slug     = lower(replace(var.location, " ", ""))
  base_name         = lower("${var.name_prefix}-${var.environment}-${local.suffix}")
  resource_group    = "${local.base_name}-rg"
  tags = {
    project     = "azure-inventory-graph"
    environment = var.environment
    managed_by  = "terraform"
  }
}

resource "random_string" "suffix" {
  length  = 5
  special = false
  upper   = false
}

resource "azurerm_resource_group" "core" {
  name     = local.resource_group
  location = var.location
  tags     = local.tags
}

resource "azurerm_virtual_network" "core" {
  name                = "${local.base_name}-vnet"
  location            = azurerm_resource_group.core.location
  resource_group_name = azurerm_resource_group.core.name
  address_space       = ["10.50.0.0/16"]
  tags                = local.tags
}

resource "azurerm_subnet" "aks" {
  name                 = "snet-aks"
  resource_group_name  = azurerm_resource_group.core.name
  virtual_network_name = azurerm_virtual_network.core.name
  address_prefixes     = ["10.50.1.0/24"]
}

resource "azurerm_subnet" "data" {
  name                 = "snet-data"
  resource_group_name  = azurerm_resource_group.core.name
  virtual_network_name = azurerm_virtual_network.core.name
  address_prefixes     = ["10.50.2.0/24"]

  delegation {
    name = "postgresql"

    service_delegation {
      name = "Microsoft.DBforPostgreSQL/flexibleServers"
      actions = [
        "Microsoft.Network/virtualNetworks/subnets/join/action",
      ]
    }
  }
}

resource "azurerm_log_analytics_workspace" "main" {
  name                = "${local.base_name}-law"
  location            = azurerm_resource_group.core.location
  resource_group_name = azurerm_resource_group.core.name
  sku                 = "PerGB2018"
  retention_in_days   = 30
  tags                = local.tags
}

resource "azurerm_application_insights" "main" {
  name                = "${local.base_name}-appi"
  location            = azurerm_resource_group.core.location
  resource_group_name = azurerm_resource_group.core.name
  workspace_id        = azurerm_log_analytics_workspace.main.id
  application_type    = "web"
  tags                = local.tags
}

resource "azurerm_kubernetes_cluster" "main" {
  name                = "${local.base_name}-aks"
  location            = azurerm_resource_group.core.location
  resource_group_name = azurerm_resource_group.core.name
  dns_prefix          = "${local.base_name}-aks"
  kubernetes_version  = "1.30"
  private_cluster_enabled = true

  default_node_pool {
    name           = "system"
    vm_size        = "Standard_D4s_v5"
    node_count     = 3
    vnet_subnet_id = azurerm_subnet.aks.id
    max_pods       = 60
  }

  identity {
    type = "SystemAssigned"
  }

  oms_agent {
    log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id
  }

  azure_active_directory_role_based_access_control {
    managed                = true
    tenant_id              = var.tenant_id
    azure_rbac_enabled     = true
    admin_group_object_ids = var.aks_admin_group_object_ids
  }

  network_profile {
    network_plugin    = "azure"
    load_balancer_sku = "standard"
    network_policy    = "azure"
    service_cidr      = "10.51.0.0/16"
    dns_service_ip    = "10.51.0.10"
  }

  tags = local.tags
}

resource "azurerm_private_dns_zone" "postgres" {
  name                = "privatelink.postgres.database.azure.com"
  resource_group_name = azurerm_resource_group.core.name
  tags                = local.tags
}

resource "azurerm_private_dns_zone_virtual_network_link" "postgres" {
  name                  = "${local.base_name}-postgres-dnslink"
  private_dns_zone_name = azurerm_private_dns_zone.postgres.name
  virtual_network_id    = azurerm_virtual_network.core.id
  resource_group_name   = azurerm_resource_group.core.name
}

resource "azurerm_postgresql_flexible_server" "main" {
  name                   = "${local.base_name}-pg"
  resource_group_name    = azurerm_resource_group.core.name
  location               = azurerm_resource_group.core.location
  version                = "16"
  delegated_subnet_id    = azurerm_subnet.data.id
  private_dns_zone_id    = azurerm_private_dns_zone.postgres.id
  administrator_login    = var.postgres_admin_username
  administrator_password = var.postgres_admin_password
  sku_name               = var.postgres_sku_name
  storage_mb             = var.postgres_storage_mb
  backup_retention_days  = 14
  zone                   = "1"
  public_network_access_enabled = false
  tags                   = local.tags

  depends_on = [azurerm_private_dns_zone_virtual_network_link.postgres]
}

resource "azurerm_cosmosdb_account" "main" {
  name                = replace("${local.base_name}cosmos", "-", "")
  location            = azurerm_resource_group.core.location
  resource_group_name = azurerm_resource_group.core.name
  offer_type          = "Standard"
  kind                = "GlobalDocumentDB"

  consistency_policy {
    consistency_level = "Session"
  }

  capabilities {
    name = "EnableGremlin"
  }

  geo_location {
    location          = azurerm_resource_group.core.location
    failover_priority = 0
  }

  public_network_access_enabled = false
  local_authentication_disabled = false
  tags                          = local.tags
}

resource "azurerm_cosmosdb_gremlin_database" "main" {
  name                = "inventory"
  resource_group_name = azurerm_resource_group.core.name
  account_name        = azurerm_cosmosdb_account.main.name
}

resource "azurerm_cosmosdb_gremlin_graph" "main" {
  name                = "topology"
  resource_group_name = azurerm_resource_group.core.name
  account_name        = azurerm_cosmosdb_account.main.name
  database_name       = azurerm_cosmosdb_gremlin_database.main.name
  partition_key_path  = "/pk"
  throughput          = 1000
}

resource "azurerm_redis_cache" "main" {
  name                = replace("${local.base_name}redis", "-", "")
  location            = azurerm_resource_group.core.location
  resource_group_name = azurerm_resource_group.core.name
  capacity            = 1
  family              = "C"
  sku_name            = "Standard"
  minimum_tls_version = "1.2"
  public_network_access_enabled = false
  tags                = local.tags
}

resource "azurerm_servicebus_namespace" "main" {
  name                = replace("${local.base_name}sb", "-", "")
  location            = azurerm_resource_group.core.location
  resource_group_name = azurerm_resource_group.core.name
  sku                 = "Standard"
  public_network_access_enabled = false
  tags                = local.tags
}

resource "azurerm_servicebus_queue" "discovery" {
  name         = "inventory-discovery"
  namespace_id = azurerm_servicebus_namespace.main.id
  max_delivery_count = 5
}

resource "azurerm_servicebus_queue" "cost" {
  name         = "inventory-cost"
  namespace_id = azurerm_servicebus_namespace.main.id
  max_delivery_count = 5
}

resource "azurerm_storage_account" "cost_exports" {
  name                            = replace("${local.base_name}st", "-", "")
  resource_group_name             = azurerm_resource_group.core.name
  location                        = azurerm_resource_group.core.location
  account_tier                    = "Standard"
  account_replication_type        = "LRS"
  is_hns_enabled                  = true
  min_tls_version                 = "TLS1_2"
  public_network_access_enabled   = false
  allow_nested_items_to_be_public = false
  tags                            = local.tags

  network_rules {
    default_action = "Deny"
    bypass         = ["AzureServices"]
  }
}

resource "azurerm_storage_container" "exports" {
  name                  = "cost-exports"
  storage_account_id    = azurerm_storage_account.cost_exports.id
  container_access_type = "private"
}

resource "azurerm_key_vault" "main" {
  name                       = replace("${local.base_name}kv", "-", "")
  location                   = azurerm_resource_group.core.location
  resource_group_name        = azurerm_resource_group.core.name
  tenant_id                  = var.tenant_id
  sku_name                   = "standard"
  purge_protection_enabled   = true
  soft_delete_retention_days = 90
  enable_rbac_authorization  = true
  public_network_access_enabled = false
  tags                       = local.tags

  network_acls {
    default_action = "Deny"
    bypass         = "AzureServices"
  }
}
