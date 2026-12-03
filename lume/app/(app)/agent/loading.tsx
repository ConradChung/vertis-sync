import { LumeLoader } from '@/components/agent/LumeLoader'

/** Route transition into the agent: its own loader on the solid agent background. */
export default function AgentLoading() {
  return <LumeLoader label="Waking Lume" className="panel-fill max-sm:min-h-[60dvh]" />
}
