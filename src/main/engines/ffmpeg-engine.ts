import { spawn } from 'node:child_process'
import { binaryManager } from '../binaries/binary-manager'
import { processRegistry } from '../core/process-registry'

/**
 * Lossless muxing helper using ffmpeg -c copy.
 */
export async function muxAudioVideo(
  taskId: string,
  videoPath: string,
  audioPath: string,
  outputPath: string
): Promise<void> {
  const bin = binaryManager.resolve('ffmpeg')
  if (!bin.resolvedPath) {
    throw new Error('ffmpeg binary not found. Please install it via BinaryManager or Homebrew.')
  }

  const args = ['-y', '-i', videoPath, '-i', audioPath, '-c', 'copy', outputPath]

  await new Promise<void>((resolve, reject) => {
    const child = spawn(bin.resolvedPath as string, args, { stdio: ['ignore', 'ignore', 'pipe'] })
    processRegistry.register(`ffmpeg:${taskId}`, 'ffmpeg', child)

    let stderr = ''
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8')
    })

    child.once('error', reject)
    child.once('exit', (code) => {
      if (code === 0) resolve()
      else reject(new Error(stderr.trim().slice(-400) || `ffmpeg mux exited with code ${code}`))
    })
  })
}
