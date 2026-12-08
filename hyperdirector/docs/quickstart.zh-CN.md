# HyperDirector 安装与运行（候选版）

本 Skill 不负责安装 Hermes、Node.js、FFmpeg、Chrome 或模型服务。先由操作员通过可信发行渠道配置工具。不要执行来历不明的下载脚本，不要修改 shell 启动文件或提升系统权限来自动安装。

- Hermes 候选宿主：v0.23.6；安装目标与 profile 请见 [hermes-release-e.md](hermes-release-e.md)。
- Node.js >= 22.19.0；HyperFrames 候选版本 0.10.18。运行时明确安装到独立可信目录，见 [runtime-baseline.md](runtime-baseline.md)。
- B2、C、D 管理式工作流均为可选试制，详见 [director-compile-b2.md](director-compile-b2.md)、[audio-production-c.md](audio-production-c.md)、[review-delivery-d.md](review-delivery-d.md)。

从受信任的 HyperDirector Git checkout 运行根目录安装器，确认当前 profile 与候选提交 SHA。安装只复制 Skill，不修改配置或 API 凭证；旧版备份在 Skills 扫描目录外。进入正确 Hermes profile，用 /hyperdirector 查看已安装 Skill。环境检查从视频项目目录执行，路径使用已安装 Skill 下的 scripts/check-env.js。检查未通过则不渲染。

候选阶段不要把试制通过理解为真实商业验收。真实成片、听感、事实及授权仍需分别验收。
