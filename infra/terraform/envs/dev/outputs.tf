output "resource_group_name" {
  value = azurerm_resource_group.core.name
}

output "aks_cluster_name" {
  value = azurerm_kubernetes_cluster.main.name
}

output "postgres_fqdn" {
  value = azurerm_postgresql_flexible_server.main.fqdn
}

output "cosmos_gremlin_endpoint" {
  value = azurerm_cosmosdb_account.main.endpoint
}

output "service_bus_namespace" {
  value = azurerm_servicebus_namespace.main.name
}

output "storage_account_name" {
  value = azurerm_storage_account.cost_exports.name
}

output "key_vault_name" {
  value = azurerm_key_vault.main.name
}
