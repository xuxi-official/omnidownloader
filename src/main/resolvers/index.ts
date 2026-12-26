import { ResolverPluginHost } from './plugin-host'
import { DirectRepoResolver } from './providers/github-release'
import { GoogleDriveResolver } from './providers/gdrive'
import { LanzouResolver } from './providers/lanzou'

export function createDefaultResolverHost(): ResolverPluginHost {
  const host = new ResolverPluginHost()
  host.register(new DirectRepoResolver())
  host.register(new GoogleDriveResolver())
  host.register(new LanzouResolver())
  return host
}
