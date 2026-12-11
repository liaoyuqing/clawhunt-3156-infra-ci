# 会员空间平台 · 基础设施 CI

本仓库交付工单 **#3156（S2-INFRA-014）**：会员空间平台的 Terraform 基础设施、TFLint 配置、Checkov 安全基线扫描，以及只在 dev 环境执行的计划摘要与单条 PR 评论。所有资源都是虚构演示数据，仓库不含真实账号、密钥或客户信息。

- 仓库地址：https://github.com/liaoyuqing/clawhunt-3156-infra-ci
- 演示用 PR（AC3/AC4 的真实链路）：https://github.com/liaoyuqing/clawhunt-3156-infra-ci/pull/1
- 机器可读验收状态：`docs/checks/ac-states.log`

## 交付内容

| 路径 | 说明 |
| --- | --- |
| `.github/workflows/infra-ci.yml` | 路径过滤 `infra/**` 的流水线：fmt、三环境 validate、tflint、checkov、计划摘要与 sticky 评论 |
| `.github/workflows/plan-comment-demo.yml` | 仅在 PR 上运行的离线计划演示：用一次性假凭证跑 `plan -refresh=false`，把摘要写成唯一评论，用于在真实 PR 上验证 AC3/AC4 |
| `.tflint.hcl` | TFLint 配置，启用 alicloud 规则集与 5 条显式规则 |
| `checkov.yaml` | Checkov 配置：只启用三条 HIGH 策略，发现即失败 |
| `checkov-policies/` | 三条策略：OSS 公共读写、RDS 公网连接、安全组 0.0.0.0/0 入站 |
| `infra/modules/` | network、security_group、oss_bucket、rds 四个模块 |
| `infra/envs/` | dev / test / prod 三套环境 |
| `scripts/plan-summary.mjs` | 把计划转成不含任何属性值的摘要 |
| `scripts/sticky-comment.mjs` | 查找并更新带固定标记的 PR 评论，重复运行只维护一条 |
| `scripts/check-workflow.py` | 工作流静态检查（SHA 固定、权限、路径、plan 范围） |
| `scripts/check-png.mjs` | 只校验 PNG 文件头（签名与 IHDR 宽高） |
| `scripts/render-log-png.ps1` | 辅助脚本：把真实日志逐行渲染成 PNG，作为页面截图之外的文本补充 |
| `tests/` | Node 原生测试 |
| `docs/checks/` | 全部检查的真实日志，15–21 号直接来自 GitHub Actions 运行与 PR 评论接口 |
| `evidence/` | `actions-*.png` 为真实浏览器访问公开 GitHub 页面后的截图；`fmt-drift.png`、`checkov-open-ingress.png`、`pipeline-green.png`、`pr-comment-live.png` 是由日志渲染的补充图（正文按此标注） |

## 依赖与运行环境

| 工具 | 版本 | 用途 |
| --- | --- | --- |
| Terraform | 1.9.8（>= 1.6） | fmt、init、validate、plan |
| TFLint | 0.66.0 | 静态检查，alicloud 规则集 0.1.0 |
| Checkov | 3.4.14 | 安全基线扫描 |
| Node.js | >= 20（本机 26.13.1，CI 固定 22） | 测试与计划摘要，无 npm 依赖 |
| Python | 3.11 | Checkov 与工作流静态检查 |
| Go | 1.23+ | 仅用于从源码构建 alicloud 规则集插件 |

安装 Python 依赖：`python -m pip install -r requirements-dev.txt`。

### TFLint alicloud 规则集插件

社区规则集 `rezNetDevOps/tflint-ruleset-alicloud` 尚无发布版本，需要从源码构建；安装后 `.tflint.hcl` 只写 `enabled = true`，不需要 `version` 与 `source`：

```bash
git clone https://github.com/rezNetDevOps/tflint-ruleset-alicloud.git
cd tflint-ruleset-alicloud
go build -o ~/.tflint.d/plugins/tflint-ruleset-alicloud .
```

Windows 下构建产物放到 `%USERPROFILE%\.tflint.d\plugins\tflint-ruleset-alicloud.exe`。成功时 `tflint --version` 输出 `ruleset.alicloud (0.1.0)`。

## 运行与测试

### 1. 格式检查

```bash
terraform fmt -check -recursive infra
```

预期退出码 0（`docs/checks/02-fmt-green.log`）。负向对照见 `demo/negative` 分支：多一个故意写坏的 `infra/envs/dev/demo-open-ingress.tf`，真实 Actions 上 fmt 作业退出码 3 并列出该文件（`docs/checks/16-actions-negative-fmt.log`、真实页面截图 `evidence/actions-checkov-failure.png`、日志渲染补充图 `evidence/fmt-drift.png`）。

### 2. 三环境初始化与校验

```bash
terraform -chdir=infra/envs/dev init -backend=false
terraform -chdir=infra/envs/dev validate
```

test 与 prod 用相同命令，三个环境都应输出 `Success! The configuration is valid.` 且退出码 0（`docs/checks/03-validate-dev.log`、`04-validate-test.log`、`05-validate-prod.log`）。

### 3. TFLint

```bash
for dir in $(find infra -name '*.tf' -printf '%h\n' | sort -u); do
  tflint --chdir="$dir" --config="$PWD/.tflint.hcl" --format compact
done
```

预期无输出、退出码 0（`docs/checks/08-tflint.log`）。负向对照把 `instance_type = "ecs.g7-large"` 放进 dev 环境，规则 `alicloud_instance_invalid_instance_type_format` 报错、退出码 1（`08-tflint-negative.log`）。

### 4. Checkov

```bash
checkov --config-file checkov.yaml
```

预期 `Failed checks: 0`、退出码 0（`07-checkov-green.log`）。负向对照在 `demo/negative` 分支加入一条 `cidr_ip = "0.0.0.0/0"` 的 ingress 规则，真实 Actions 上 `CKV_ALI_SG_OPEN_INGRESS` 对 `alicloud_security_group_rule.open_demo` FAILED、退出码 1（`docs/checks/17-actions-negative-checkov.log`、真实页面截图 `evidence/actions-checkov-failure.png`，画面内的注释文本就是该命中项、日志渲染补充图 `evidence/checkov-open-ingress.png`）。

### 5. 单元测试

```bash
node --test
```

预期 10 个用例全部通过、退出码 0（`09-unit-tests.log`）。覆盖计划计数、评论标记唯一、评论不含计划属性值、密钥样式文本清理、首次创建评论、二次更新同一评论、重复评论收敛、缺少 token 时拒绝请求。

### 6. 计划摘要与评论干跑

```bash
terraform -chdir=infra/envs/dev plan -out=tfplan
terraform -chdir=infra/envs/dev show -json tfplan > plan.json
node scripts/plan-summary.mjs --plan plan.json --environment dev --out plan-summary.json
node scripts/sticky-comment.mjs --summary plan-summary.json --dry-run
```

`plan-summary.mjs` 只读取 `resource_changes[].address` 与 `change.actions`，不读取任何属性值；`--dry-run` 只打印评论正文。实测 dev 计划为 8 个新增资源，连续两次干跑正文完全一致（`10-sticky-dryrun.log`）。

### 7. 真实 PR 上的评论生命周期

`plan-comment-demo.yml` 在 PR 上跑一次离线计划（一次性假凭证 + `-refresh=false`，不调用任何云 API），然后把摘要写成一条评论：

1. PR 首次打开：创建评论 `7628172506`，摘要为 8 个新增资源（`docs/checks/20-actions-pr-plan-comment.log`）。
2. 第二次推送新提交：`comments_total=1`，同一条评论被原地更新为 9 个新增资源，`created_at` 不变、`updated_at` 前进（`docs/checks/21-pr-comment-api.log`）。
3. 用 `scripts/scan-comment.mjs` 扫描真实评论正文：标记唯一、无 40 位哈希、无密码/密钥/连接串字样（`docs/checks/14-comment-content-scan.log`）。

## CI 流水线设计

`infra-ci.yml` 在 `push` 与 `pull_request` 上触发，路径过滤为 `infra/**` 以及工作流、TFLint、Checkov、脚本和测试文件。

| 作业 | 内容 |
| --- | --- |
| terraform-fmt | `terraform fmt -check -recursive infra` |
| terraform-validate | 矩阵 dev / test / prod，各自 `init -backend=false` + `validate` |
| tflint | 从源码构建 alicloud 规则集插件后逐目录运行 TFLint |
| checkov | 使用 `checkov.yaml`，HIGH 项失败 |
| comment-scripts | `node --test`（Node 22，已固定 setup-node 版本） |
| plan-dev | 只在 PR 上运行、只针对 dev；凭证来自 GitHub Environment `dev` 的 `ALICLOUD_ACCESS_KEY` / `ALICLOUD_SECRET_KEY`；生成计划摘要并更新唯一评论 |

权限为 `contents: read`、`pull-requests: write`。所有第三方 action 都用完整 commit SHA 固定，版本见工作流行内注释。流水线不执行 `terraform apply`，prod 不参与 plan。

`plan-comment-demo.yml` 是本账号在没有云凭证时验证 AC3/AC4 的真实链路：它不替代 `plan-dev`，只证明评论的创建与原地更新在真实 PR 上成立。

### sticky 评论逻辑

评论正文第一行是固定标记 `<!-- infra-ci:terraform-plan-summary -->`。`sticky-comment.mjs` 先列出该 PR 的全部评论，找到带标记的第一条：没有则创建，有则 `PATCH` 原评论；历史运行留下多条时删除多余条目，最终只保留一条。单元测试用注入的假 GitHub API 验证“首次创建 → 二次更新同一条 → 重复收敛为一条”，真实 PR 上的表现见 `docs/checks/21-pr-comment-api.log`。

## 验收自测

| AC | 操作 | 预期 | 实测（真实 Actions / 真实 PR） | 证据 |
| --- | --- | --- | --- | --- |
| 1 格式错误使 fmt 失败 | `demo/negative` 分支多一个写坏的 `.tf` 后推送到真实仓库 | 非零退出并列出文件 | 作业 `terraform fmt` failure，退出码 3，输出 `infra/envs/dev/demo-open-ingress.tf`；main 上同作业 success | `16-actions-negative-fmt.log`、`15-actions-main-run.log`、`evidence/actions-checkov-failure.png`（真实页面） |
| 2 0.0.0.0/0 入站使 checkov 失败 | `demo/negative` 分支加入 `cidr_ip = "0.0.0.0/0"` 的 ingress | 非零退出且安全组策略命中 | 作业 `checkov (high severity)` failure，运行页注释显示 `CKV_ALI_SG_OPEN_INGRESS` 对 `alicloud_security_group_rule.open_demo` FAILED；main 上 success | `17-actions-negative-checkov.log`、`evidence/actions-checkov-failure.png`（真实页面，注释文本可见） |
| 3 同一 PR 只维护一条计划评论 | 打开 PR #1，再向同一分支推送 | 只一条评论，后续推送更新而非新增 | `comments_total=1`；评论 `7628172506` 由 8 个新增资源更新为 9 个，`created_at` 始终不变，第三次运行（run 48840278374）后仍为同一条 | `20-actions-pr-plan-comment.log`、`21-pr-comment-api.log`、`evidence/actions-pr-comment.png`（真实页面） |
| 4 评论不含密码/密钥/连接串 | 扫描真实评论正文 | 不出现这些值 | 19 项扫描全 PASS：无 password/secret/access_key/连接串前缀、标记唯一、无 40 位哈希 | `14-comment-content-scan.log`、`evidence/pr-comment-body.md` |

负向对照的隔离性：`demo/negative` 分支上只有 fmt 与 checkov 两个作业变红，validate×3、tflint、comment-scripts 仍为绿（`docs/checks/18-actions-negative-jobs.log`），说明红灯来自这两道门禁本身。

## 证据索引

| 文件 | 内容 |
| --- | --- |
| `docs/checks/00-pipeline-summary.txt` | 全部命令与退出码一览 |
| `docs/checks/01..08` | 本地 fmt / validate / checkov / tflint 的正负向日志 |
| `docs/checks/09-unit-tests.log` | 10 个 Node 用例 |
| `docs/checks/10-sticky-dryrun.log` | 真实计划摘要 + 两次干跑（正文一致） |
| `docs/checks/11-png-headers.log` | PNG 文件头校验（签名/宽高/字节数） |
| `docs/checks/12-workflow-static.log` | 工作流静态检查 20 项 |
| `docs/checks/14-comment-content-scan.log` | 真实评论正文的 19 项内容扫描 |
| `docs/checks/15-actions-main-run.log` | main 分支真实 Actions 全绿（run 48840807030，页面截图 `evidence/actions-main-green.png`） |
| `docs/checks/16-actions-negative-fmt.log` | 真实 Actions 上 fmt 失败（run 48841454419） |
| `docs/checks/17-actions-negative-checkov.log` | 真实 Actions 上 checkov 命中 0.0.0.0/0 入站，含运行页面注释原文 |
| `docs/checks/18-actions-negative-jobs.log` | 负向对照的完整 job 结果（只有两道门禁红） |
| `docs/checks/19-actions-pr-infra-ci.log` | PR 上主流水线 7 绿 1 红（plan 缺 dev 凭证的真实错误行） |
| `docs/checks/20-actions-pr-plan-comment.log`、`21-pr-comment-api.log` | 评论创建与原地更新的真实 API 结果 |
| `docs/checks/22-anonymous-access.log` | 无令牌匿名读取实测 |
| `evidence/actions-*.png` | 真实浏览器（headless Microsoft Edge，1920 宽视口）访问公开 GitHub Actions / PR 页面后的截图，未加工 |
| `evidence/*.png`（其余） | 由日志逐行渲染的补充图，正文按“日志渲染图”标注 |

## 已知限制

1. **生产 plan 作业在无凭证的 PR 上必然失败**：`plan-dev` 需要 GitHub Environment `dev` 的云凭证，本账号的仓库没有配置这些 secrets，所以 PR #1 上该作业在 `configure provider: no valid credential sources` 处退出 1（`19-actions-pr-infra-ci.log`）；其余 7 个作业全绿。评论链路本身由 `plan-comment-demo.yml` 在真实 PR 上验证通过。仓库接入真实凭证后，`plan-dev` 会直接产出同结构的摘要评论。
2. **plan 使用本地空状态**：CI plan 步骤以 `-backend=false` 初始化，未连接远程 state，摘要反映“从零创建”的演示计划。接入真实 OSS 后端时需要在 plan 作业注入 `-backend-config`，计划数量会随真实 state 改变。
3. **alicloud 规则集无发布版本**：上游 README 明确说明尚未发布 release，本地与 CI 都是源码构建。CI 使用 `go install ...@latest`，建议接入后固定到某个 commit。
4. **证据分三类，正文逐张标注**：（a）`evidence/actions-*.png` 是真实浏览器访问公开 GitHub 页面（运行页、作业页、PR 页）的截图，画面里能看到红色失败标记、作业名与 checkov 注释原文；（b）`test-*.log` / `docs/checks/*.log` 是同值的文本日志，含命令与退出码；（c）`fmt-drift.png`、`checkov-open-ingress.png`、`pipeline-green.png`、`pr-comment-live.png` 是按日志逐行渲染的补充图，只作版式参考，权威内容以（a）（b）为准。
5. **受限网络下的 provider 下载**：本机直连 Terraform Registry 获取 alicloud provider 签名文件失败，本地复现使用阿里云 Terraform 镜像；CI 在 GitHub 托管运行器上直连官方 registry，不需要该镜像配置。
6. **未执行 apply**：仓库只做格式、校验、静态检查与计划，不含 apply 步骤，也不在 prod 上 plan。

## 数据与安全声明

所有资源名、桶名、CIDR、实例规格均为虚构演示值；仓库不含任何访问密钥、连接串、客户名称或个人数据。生产 `plan-dev` 作业的云凭证只在 CI 运行时由 GitHub Environment `dev` 的 secrets 注入，不写入仓库、日志或计划评论。

`plan-comment-demo.yml` 的离线计划**不包含任何真实或静态凭据**：该作业在每一步运行时用 shell 现场生成一次性值并导出（`export ALICLOUD_ACCESS_KEY="demo$(date +%s)$RANDOM"`、`export ALICLOUD_SECRET_KEY="demo$(date +%s%N)$RANDOM"`），仓库文件中没有任何凭据字面量；计划带 `-refresh=false` 且模板不含 data source，provider 只校验变量是否存在，因此这些一次性值不会发往任何云 API。
