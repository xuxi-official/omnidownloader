import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { isAbsolute } from 'node:path'

export interface PostHookConfig {
  /** Strictly OFF by default (Decision 6A). Must be explicitly enabled by user. */
  enabled: boolean
  userAcknowledgedRisk: boolean
  scriptPath: string | null
}

/**
 * Post-download custom shell hook runner with strict opt-in guardrails (Decision 6A).
 */
export async function runPostDownloadHook(
  config: PostHookConfig,
  env: { filePath: string; taskId: string; title: string }
): Promise<{ executed: boolean; reason?: string }> {
  if (!config.enabled || !config.userAcknowledgedRisk) {
    return { executed: false, reason: 'Hook disabled or risk not acknowledged' }
  }
  if (!config.scriptPath || !isAbsolute(config.scriptPath) || !existsSync(config.scriptPath)) {
    return { executed: false, reason: 'Invalid or missing absolute script path' }
  }

  await new Promise<void>((resolve, reject) => {
    const child = spawn(config.scriptPath as string, [env.filePath], {
      stdio: 'ignore',
      env: {
        ...process.env,
        OMNI_TASK_ID: env.taskId,
        OMNI_TASK_TITLE: env.title,
        OMNI_FILE_PATH: env.filePath
      }
    })
    child.once('error', reject)
    child.once('exit', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`Post-download hook exited with code ${code}`))
    })
  })

  return { executed: true }
}
