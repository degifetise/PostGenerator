import { useQuery } from '@tanstack/react-query'
import { api } from '../services/api'

export function useSettings() {
  return useQuery({ queryKey: ['settings'], queryFn: api.getSettings, staleTime: 60_000 })
}

export function useTemplates() {
  return useQuery({ queryKey: ['templates'], queryFn: api.listTemplates })
}
