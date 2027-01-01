// Copyright (c) 2026 Wenbing Jing. MIT License.
// SPDX-License-Identifier: MIT.
//
// 插件安装通道（S4-3）—— npm tarball 源的下载/校验/解包/落盘。
//
// 设计（设计件 §2.6）：
//   - 安装 = 下载（reqwest 已在依赖树）+ Rust 侧 tar 解包 + 路径安全 +
//     原子落盘（先解到 .tmp-<rand> 再 rename；重名拒绝）；
//   - manifest 校验留在 TS loader 既有单一入口（Rust 只做「tar 解包 +
//     路径安全」——不镜像 zod 校验规则，避免双真源）；
//   - source 三形态：(a) registry 规格（name/version/registry——缺省
//     registry.npmjs.org，拼 tarball URL 下载）；(b) tarball URL 或本地
//     文件路径（同一解包校验路径）；(c) 本地目录——复制进 plugins 根
//     （loader 只扫自己根，指向外部目录无效）；
//   - 更新 = 同名重装（平台化 P3 · 契约版本化，2026-08-27）：安装前做
//     manifest.version 比较——incoming > installed = 原子换装（.old 备份 +
//     rename，失败回滚）；incoming == installed 拒绝（同版本重装请先卸载）；
//     incoming < installed 拒绝降级；force = true 跳过比较（显式逃生门）。
//     semver 解析失败（非 a.b.c[-pre] 形态）同样拒绝——不猜、不静默升级。
//
// 路径安全（tar-slip 防护，v1 P3 原案 + DSH 供应链警告合并）：tar crate
// unpack 不带内置防护——entry 逐条校验：拒绝绝对路径 / `..` 段 / 符号链接
// 条目；npm tarball 顶层还有 `package/` 前缀（剥掉后落盘）。
//
// 供应链警告立场（ADR §5 维持）：完全信任模型——安装 UI 常驻警告文本，
// 不做签名/校验和（用户已拍板，如实声明不加固）。
//
// 卸载/禁用：plugin_uninstall（目录挪进 .trash 回收）/ plugin_set_enabled
// （plugins.json 读改写——webview 无盘权必须走 RPC；S0 已定文件形状
// {"disabled": [...]}）。
// 生效时机（平台化 Phase 4 · D6）：前端在 RPC 落盘后即时装卸插件 fiber
// （运行时生效）；本 Rust 侧只管盘面与进程。

use std::io::Read;
use std::path::{Path, PathBuf};

/// 安装源三形态（前端序列化传入；snake_case 键——RPC 契约纪律）。
#[derive(Debug, Clone)]
pub(crate) enum PluginSource {
    /// registry 规格：包名（可含 version）+ 可选 registry base URL。
    Registry {
        name: String,
        version: Option<String>,
        registry: Option<String>,
    },
    /// tarball：URL（http/https）或本地文件路径。
    Tarball(String),
    /// 本地插件目录——复制进 plugins 根。
    LocalDir(PathBuf),
    /// 链接安装（dev link）——plugins 根下建目录链接指向源码目录，
    /// 改源码后「重新加载」即生效；卸载只删链接，源码原样保留。
    Link(PathBuf),
}

impl PluginSource {
    /// 从 RPC 参数解析（source_kind + name/version/registry/location）。
    pub(crate) fn from_params(params: &serde_json::Value) -> Result<Self, String> {
        let kind = params
            .get("source_kind")
            .and_then(|v| v.as_str())
            .ok_or_else(|| {
                "参数 'source_kind' 缺失（允许: registry | tarball | local_dir）".to_string()
            })?;
        match kind {
            "registry" => {
                let name = params
                    .get("name")
                    .and_then(|v| v.as_str())
                    .ok_or_else(|| "registry 源需要参数 'name'".to_string())?
                    .to_string();
                if name.trim().is_empty() {
                    return Err("registry 源 'name' 不能为空".to_string());
                }
                let version = params
                    .get("version")
                    .and_then(|v| v.as_str())
                    .map(String::from);
                let registry = params
                    .get("registry")
                    .and_then(|v| v.as_str())
                    .map(String::from);
                Ok(PluginSource::Registry {
                    name,
                    version,
                    registry,
                })
            }
            "tarball" => {
                let loc = params
                    .get("location")
                    .and_then(|v| v.as_str())
                    .ok_or_else(|| "tarball 源需要参数 'location'（URL 或本地路径）".to_string())?
                    .to_string();
                if loc.trim().is_empty() {
                    return Err("tarball 源 'location' 不能为空".to_string());
                }
                Ok(PluginSource::Tarball(loc))
            }
            "local_dir" => {
                let loc = params
                    .get("location")
                    .and_then(|v| v.as_str())
                    .ok_or_else(|| "local_dir 源需要参数 'location'（本地目录）".to_string())?
                    .to_string();
                let path = PathBuf::from(&loc);
                if !path.is_dir() {
                    return Err(format!("local_dir 源目录不存在或不是目录: {loc}"));
                }
                // 源目录不能位于插件安装根内（2026-11-24）：源 = 目标的
                // 「就地安装」会让卸载删掉唯一一份源码（先建根再 canonicalize；
                // Windows canonicalize 带 \\?\ 前缀，两边同法才可比）。
                let root = crate::plugin_assets::plugins_root();
                let _ = std::fs::create_dir_all(&root);
                let root_canon = std::fs::canonicalize(&root).unwrap_or_else(|_| root.clone());
                let path_canon = std::fs::canonicalize(&path)
                    .map_err(|e| format!("local_dir 源路径不可解析（{loc}）: {e}"))?;
                if path_canon.starts_with(&root_canon) {
                    return Err(format!(
                        "local_dir 源不能位于插件安装根内（{}）——请把源码放到外部目录再安装；否则卸载会删掉唯一一份",
                        root_canon.display()
                    ));
                }
                Ok(PluginSource::LocalDir(path))
            }
            "link" => {
                let loc = params
                    .get("location")
                    .and_then(|v| v.as_str())
                    .ok_or_else(|| "link 源需要参数 'location'（本地目录）".to_string())?
                    .to_string();
                let path = PathBuf::from(&loc);
                if !path.is_dir() {
                    return Err(format!("link 源目录不存在或不是目录: {loc}"));
                }
                // 链接源同样不能位于安装根内（链自己）
                let root = crate::plugin_assets::plugins_root();
                let _ = std::fs::create_dir_all(&root);
                let root_canon = std::fs::canonicalize(&root).unwrap_or_else(|_| root.clone());
                let path_canon = std::fs::canonicalize(&path)
                    .map_err(|e| format!("link 源路径不可解析（{loc}）: {e}"))?;
                if path_canon.starts_with(&root_canon) {
                    return Err(format!(
                        "link 源不能位于插件安装根内（{}）——链接安装请指向根外的源码目录",
                        root_canon.display()
                    ));
                }
                Ok(PluginSource::Link(path))
            }
            _ => Err(format!(
                "未知 source_kind: {kind}（允许: registry | tarball | local_dir）"
            )),
        }
    }
}

/// registry 规格 → tarball URL（npm 约定：<registry>/<name>/-/<name>-<version>.tgz）。
fn registry_tarball_url(name: &str, version: &str, registry: &str) -> String {
    // scoped 包的 tarball 路径惯例：@scope/name → @scope/name/-/name-version.tgz
    // （file 段用包 basename）
    let file_stem = name.rsplit('/').next().unwrap_or(name);
    format!("{registry}/{name}/-/{file_stem}-{version}.tgz")
}

/// 安装主流程（spawn_blocking 调用）：取包 → 解包校验 → 版本守卫 → 原子落盘。
/// 返回安装的插件目录名（npm 包名，scope 保留）。
pub(crate) async fn plugin_install(
    source: PluginSource,
    expect_name: Option<String>,
    force: bool,
) -> Result<String, String> {
    // 1) 取字节（下载或本地读）
    let bytes = fetch_source_bytes(&source).await?;
    // 2) 解包校验 + 版本守卫 + 落盘（阻塞 IO → spawn_blocking）
    tokio::task::spawn_blocking(move || install_from_tarball_bytes(&bytes, expect_name, force))
        .await
        .map_err(|e| format!("plugin_install 任务失败: {e}"))?
}

/// 本地目录安装（复制进 plugins 根后校验 manifest 存在性）。
pub(crate) async fn plugin_install_local_dir(
    dir: PathBuf,
    expect_name: Option<String>,
    force: bool,
) -> Result<String, String> {
    tokio::task::spawn_blocking(move || install_from_local_dir(&dir, expect_name, force))
        .await
        .map_err(|e| format!("plugin_install_local_dir 任务失败: {e}"))?
}

/// 源 → tarball 字节（registry 拼 URL 下载；tarball 源区分 URL/本地路径）。
async fn fetch_source_bytes(source: &PluginSource) -> Result<Vec<u8>, String> {
    match source {
        PluginSource::Registry {
            name,
            version,
            registry,
        } => {
            let reg = registry
                .clone()
                .unwrap_or_else(|| "https://registry.npmjs.org".to_string())
                .trim_end_matches('/')
                .to_string();
            // version 缺省 → 查 registry metadata 拿 latest（一次 JSON 往返）
            let ver = match version {
                Some(v) => v.clone(),
                None => fetch_latest_version(&reg, name).await?,
            };
            let url = registry_tarball_url(name, &ver, &reg);
            download(&url).await
        }
        PluginSource::Tarball(loc) => {
            if loc.starts_with("http://") || loc.starts_with("https://") {
                download(loc).await
            } else {
                // 本地文件路径（开发期 npm pack 产物）
                let path = PathBuf::from(loc);
                if !path.is_file() {
                    return Err(format!("本地 tarball 不存在: {loc}"));
                }
                let cap = path
                    .metadata()
                    .map_err(|e| format!("读取 tarball 元数据失败: {e}"))?
                    .len() as usize;
                std::fs::read(&path)
                    .map_err(|e| format!("读取本地 tarball 失败: {e}"))
                    .and_then(|b| {
                        // 大小护栏（镜像 MAX_PLUGIN_FILE_BYTES 的量级——防误指大文件）
                        if b.len() > cap.max(1) * 2 + 1 && b.len() > 256 * 1024 * 1024 {
                            Err(format!(
                                "tarball 过大（{} MB），超过 256MB 上限",
                                b.len() / 1024 / 1024
                            ))
                        } else {
                            Ok(b)
                        }
                    })
            }
        }
        PluginSource::LocalDir(_) => {
            Err("内部错误：LocalDir 源不走 fetch_source_bytes".to_string())
        }
        PluginSource::Link(_) => Err("内部错误：Link 源不走 fetch_source_bytes".to_string()),
    }
}

/// registry metadata 查询 latest 版本（失败可见）。
async fn fetch_latest_version(registry: &str, name: &str) -> Result<String, String> {
    let url = format!("{registry}/{name}");
    let client = reqwest::Client::builder()
        .build()
        .map_err(|e| format!("构造 HTTP 客户端失败: {e}"))?;
    let resp = client
        .get(&url)
        .header("Accept", "application/vnd.npm.install-metadata+json")
        .send()
        .await
        .map_err(|e| format!("查询 {url} 失败: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("查询 {url} 返回 HTTP {}", resp.status()));
    }
    let meta: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("解析 registry 元数据失败: {e}"))?;
    meta.get("dist-tags")
        .and_then(|d| d.get("latest"))
        .and_then(|v| v.as_str())
        .map(String::from)
        .ok_or_else(|| format!("registry 元数据缺 dist-tags.latest: {url}"))
}

/// 下载限制（与 IPC 护栏同量级——插件 tarball 是小包）。
const MAX_TARBALL_BYTES: u64 = 256 * 1024 * 1024;

async fn download(url: &str) -> Result<Vec<u8>, String> {
    let client = reqwest::Client::builder()
        .build()
        .map_err(|e| format!("构造 HTTP 客户端失败: {e}"))?;
    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("下载 {url} 失败: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("下载 {url} 返回 HTTP {}", resp.status()));
    }
    if let Some(len) = resp.content_length() {
        if len > MAX_TARBALL_BYTES {
            return Err(format!("tarball 过大（{len} 字节），超过 256MB 上限"));
        }
    }
    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("读取下载流失败: {e}"))?;
    if bytes.len() as u64 > MAX_TARBALL_BYTES {
        return Err(format!(
            "tarball 过大（{} 字节），超过 256MB 上限",
            bytes.len()
        ));
    }
    Ok(bytes.to_vec())
}

/// tarball 字节 → 校验 + 版本守卫 + 原子落盘。返回安装的插件目录名。
fn install_from_tarball_bytes(
    bytes: &[u8],
    expect_name: Option<String>,
    force: bool,
) -> Result<String, String> {
    // 1) 解包到内存结构（entry 路径 → 字节），同步做 tar-slip 校验与
    //    npm `package/` 前缀剥离
    let entries = extract_tarball(bytes)?;
    if entries.is_empty() {
        return Err("tarball 为空（无可安装条目）".to_string());
    }
    // 2) manifest 存在性（name 以 manifest 为准——loader 校验规则在 TS 侧单一真源，
    //    Rust 只验「像个插件包」的最小形状）
    let manifest = entries
        .iter()
        .find(|(p, _)| p == "manifest.json")
        .map(|(_, b)| b.clone())
        .ok_or_else(|| "tarball 缺 manifest.json（根层——npm package/ 前缀已剥）".to_string())?;
    let manifest_name = parse_manifest_name(&manifest)?;
    if let Some(expected) = &expect_name {
        if &manifest_name != expected {
            return Err(format!(
                "manifest.name ({manifest_name}) 与 expect_name ({expected}) 不一致——拒绝安装"
            ));
        }
    }
    let incoming_version = parse_manifest_version(&manifest)?;
    // 3) 版本守卫（平台化 P3）——Fresh 落盘 / Replace 换装 / 同版本·降级拒绝
    let plugins_root = crate::plugin_assets::plugins_root();
    let plan = plan_install(&plugins_root, &manifest_name, &incoming_version, force)?;
    let target = plugins_root.join(&manifest_name);
    let tmp = plugins_root.join(format!(".tmp-{}-{}", std::process::id(), rand_suffix()));
    let _guard = TmpDirGuard(&tmp);
    std::fs::create_dir_all(&tmp).map_err(|e| format!("创建临时目录失败: {e}"))?;
    for (rel, data) in &entries {
        let dest = tmp.join(rel);
        if let Some(parent) = dest.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("创建目录 {parent:?} 失败: {e}"))?;
        }
        std::fs::write(&dest, data).map_err(|e| format!("写入 {rel} 失败: {e}"))?;
    }
    match plan {
        InstallPlan::Fresh => {
            std::fs::rename(&tmp, &target)
                .map_err(|e| format!("原子落盘失败（rename {tmp:?} → {target:?}）: {e}"))?;
        }
        InstallPlan::Replace => replace_existing(&tmp, &target)?,
    }
    Ok(manifest_name)
}

/// 本地目录安装：复制进 plugins 根 + manifest 存在性校验 + 版本守卫（同款原子纪律）。
fn install_from_local_dir(
    dir: &Path,
    expect_name: Option<String>,
    force: bool,
) -> Result<String, String> {
    let manifest_path = dir.join("manifest.json");
    if !manifest_path.is_file() {
        return Err(format!("本地目录缺 manifest.json: {}", dir.display()));
    }
    let manifest = std::fs::read(&manifest_path).map_err(|e| format!("读取 manifest 失败: {e}"))?;
    let manifest_name = parse_manifest_name(&manifest)?;
    if let Some(expected) = &expect_name {
        if &manifest_name != expected {
            return Err(format!(
                "manifest.name ({manifest_name}) 与 expect_name ({expected}) 不一致——拒绝安装"
            ));
        }
    }
    let incoming_version = parse_manifest_version(&manifest)?;
    let plugins_root = crate::plugin_assets::plugins_root();
    let plan = plan_install(&plugins_root, &manifest_name, &incoming_version, force)?;
    let target = plugins_root.join(&manifest_name);
    let tmp = plugins_root.join(format!(".tmp-{}-{}", std::process::id(), rand_suffix()));
    let _guard = TmpDirGuard(&tmp);
    copy_dir_recursive(dir, &tmp)?;
    match plan {
        InstallPlan::Fresh => {
            std::fs::rename(&tmp, &target).map_err(|e| format!("原子落盘失败: {e}"))?
        }
        InstallPlan::Replace => replace_existing(&tmp, &target)?,
    }
    Ok(manifest_name)
}

/// 链接安装（dev link）：plugins/<名> 建目录链接指向源码目录。改源码后
/// 点「重新加载」即生效，不用反复卸载/装。卸载只删链接，源码原样保留。
fn install_from_link(dir: &Path, expect_name: Option<String>) -> Result<String, String> {
    let manifest_path = dir.join("manifest.json");
    if !manifest_path.is_file() {
        return Err(format!("链接源缺 manifest.json: {}", dir.display()));
    }
    let manifest = std::fs::read(&manifest_path).map_err(|e| format!("读取 manifest 失败: {e}"))?;
    let manifest_name = parse_manifest_name(&manifest)?;
    if let Some(expected) = &expect_name {
        if &manifest_name != expected {
            return Err(format!(
                "manifest.name ({manifest_name}) 与 expect_name ({expected}) 不一致——拒绝安装"
            ));
        }
    }
    let plugins_root = crate::plugin_assets::plugins_root();
    std::fs::create_dir_all(&plugins_root).map_err(|e| format!("创建插件根失败: {e}"))?;
    let target = plugins_root.join(&manifest_name);
    if std::fs::symlink_metadata(&target).is_ok() {
        let existing = read_install_meta(&manifest_name);
        let is_link = existing
            .as_ref()
            .and_then(|m| m.get("source_kind"))
            .and_then(|v| v.as_str())
            == Some("link");
        if !is_link {
            return Err(format!(
                "{manifest_name} 已作为普通安装存在——先卸载它，再改用链接安装"
            ));
        }
        remove_dir_link(&target)?;
    }
    create_dir_link(&target, dir)?;
    // meta 由本函数自己写（测试/非 RPC 路径也必须让卸载认得出是链接）
    write_install_meta(&manifest_name, &PluginSource::Link(dir.to_path_buf()))?;
    Ok(manifest_name)
}

/// 链接安装的 async 外壳（RPC 调用面，阻塞 IO 走 spawn_blocking）。
pub(crate) async fn plugin_install_link(
    dir: PathBuf,
    expect_name: Option<String>,
) -> Result<String, String> {
    tokio::task::spawn_blocking(move || install_from_link(&dir, expect_name))
        .await
        .map_err(|e| format!("plugin_install_link 任务失败: {e}"))?
}

#[cfg(windows)]
fn create_dir_link(target: &Path, source: &Path) -> Result<(), String> {
    // junction（mklink /J）不需要符号链接特权（开发者模式/管理员）——
    // Windows 上裸 symlink_dir 在普通账户会失败。
    let out = std::process::Command::new("cmd")
        .arg("/C")
        .arg("mklink")
        .arg("/J")
        .arg(target)
        .arg(source)
        .output()
        .map_err(|e| format!("创建目录链接失败: {e}"))?;
    if !out.status.success() {
        return Err(format!(
            "mklink /J 失败: {}",
            String::from_utf8_lossy(&out.stderr).trim()
        ));
    }
    Ok(())
}

#[cfg(not(windows))]
fn create_dir_link(target: &Path, source: &Path) -> Result<(), String> {
    std::os::unix::fs::symlink(source, target).map_err(|e| format!("创建目录链接失败: {e}"))
}

#[cfg(windows)]
fn remove_dir_link(target: &Path) -> Result<(), String> {
    // 重解析点（junction）：remove_dir 只删链接本身；remove_dir_all 会跟随
    // 删进目标目录（dev link 下 = 删源码）——这里绝不能用递归删除。
    std::fs::remove_dir(target).map_err(|e| format!("删除目录链接失败: {e}"))
}

#[cfg(not(windows))]
fn remove_dir_link(target: &Path) -> Result<(), String> {
    std::fs::remove_file(target).map_err(|e| format!("删除目录链接失败: {e}"))
}

/// 单条 entry 路径的 tar-slip 围栏（raw 与剥前缀后的 rel 都要过——
/// 「package/C:/x」剥完才露出盘符形态）。
fn validate_safe_rel(p: &str) -> Result<(), String> {
    if p.starts_with('/') || p.starts_with('\\') {
        return Err(format!("tar entry 绝对路径（拒绝）: {p}"));
    }
    if p.split('/').any(|seg| seg == "..") {
        return Err(format!("tar entry 含 .. 段（拒绝）: {p}"));
    }
    if p.split('/').any(|seg| seg.is_empty()) {
        return Err(format!("tar entry 含空路径段（拒绝）: {p}"));
    }
    if p.len() >= 2 && p.as_bytes()[1] == b':' {
        return Err(format!("tar entry 含盘符形态（拒绝）: {p}"));
    }
    Ok(())
}

/// tarball 解包 + tar-slip 校验 + npm package/ 前缀剥离。
/// 返回（相对路径 → 字节）——纯函数（测试面）。
fn extract_tarball(bytes: &[u8]) -> Result<Vec<(String, Vec<u8>)>, String> {
    let gz = flate2::read::GzDecoder::new(bytes);
    let mut archive = tar::Archive::new(gz);
    let mut out = Vec::new();
    for entry in archive
        .entries()
        .map_err(|e| format!("tar 解包失败: {e}"))?
    {
        let mut entry = entry.map_err(|e| format!("tar entry 读取失败: {e}"))?;
        let header_type = entry.header().entry_type();
        // 符号链接条目拒绝（tar-slip 攻击面：链接落盘后指向外部路径）
        if header_type.is_symlink() || header_type.is_hard_link() {
            return Err(format!(
                "tar 含链接条目（拒绝——tar-slip 防护）: {}",
                entry.path().unwrap_or_default().display()
            ));
        }
        let path = entry
            .path()
            .map_err(|e| format!("tar entry 路径不可读: {e}"))?
            .to_path_buf();
        let raw = path
            .to_str()
            .ok_or_else(|| format!("tar entry 路径非 UTF-8: {:?}", path))?
            .replace('\\', "/");
        // 围栏查原始路径（剥离前的攻击面）
        validate_safe_rel(&raw)?;
        // 剥 npm 顶层 package/ 前缀（多段也剥——部分打包器嵌套）
        let rel = strip_package_prefix(&raw);
        if rel.is_empty() {
            continue; // 顶层目录条目本身
        }
        // 围栏再查剥后的路径（「package/C:/x」剥完才露出盘符形态）
        validate_safe_rel(&rel)?;
        if !entry.header().entry_type().is_file() && !entry.header().entry_type().is_dir() {
            continue; // 非常规文件跳过（fifo 等罕见类型）
        }
        if entry.header().entry_type().is_dir() {
            continue; // 目录条目由写文件时的 create_dir_all 隐式创建
        }
        let mut data = Vec::new();
        entry
            .read_to_end(&mut data)
            .map_err(|e| format!("tar entry 内容读取失败: {rel}: {e}"))?;
        out.push((rel, data));
    }
    Ok(out)
}

/// 剥 npm tarball 的顶层 package/ 前缀（非 package 前缀的包形态不剥——
/// 直接以根层文件落盘）。
fn strip_package_prefix(rel: &str) -> String {
    let mut s = rel;
    while let Some(rest) = s.strip_prefix("package/") {
        s = rest;
    }
    s.to_string()
}

/// manifest.name 提取（最小形状——完整校验在 TS loader）。
fn parse_manifest_name(manifest: &[u8]) -> Result<String, String> {
    let v: serde_json::Value =
        serde_json::from_slice(manifest).map_err(|e| format!("manifest.json 解析失败: {e}"))?;
    v.get("name")
        .and_then(|n| n.as_str())
        .filter(|n| !n.trim().is_empty())
        .map(String::from)
        .ok_or_else(|| "manifest.json 缺 name 字段".to_string())
}

/// 解析 manifest.json 的 version 字段（缺字段 = Err——版本比较的输入必须显式）。
fn parse_manifest_version(manifest: &[u8]) -> Result<String, String> {
    let v: serde_json::Value =
        serde_json::from_slice(manifest).map_err(|e| format!("manifest.json 解析失败: {e}"))?;
    v.get("version")
        .and_then(|n| n.as_str())
        .filter(|n| !n.trim().is_empty())
        .map(String::from)
        .ok_or_else(|| "manifest.json 缺 version 字段".to_string())
}

/// 预发布段标识符（semver 规则：数字段数值比且 < 字母段；字母段按字典序）。
#[derive(Debug, PartialEq, Eq)]
enum PrereleaseId {
    Numeric(u64),
    Alpha(String),
}

/// semver 核心三元组 + 可选预发布段（"1.2.3" | "1.2.3-alpha.1"）。
type Semver = (u64, u64, u64, Option<Vec<PrereleaseId>>);

/// 宽松 semver 解析（a.b.c[-pre]；build 元数据段 @+ 忽略——不参与比较）。
/// 解析失败 = Err（调用方拒绝安装，不猜、不静默）。
fn parse_semver(v: &str) -> Result<Semver, String> {
    let v = v.trim();
    let core = v.split(['+', '-']).next().unwrap_or("");
    let nums: Vec<&str> = core.split('.').collect();
    if nums.len() != 3 {
        return Err(format!("version 非 a.b.c 形态: {v}"));
    }
    let mut triple = [0u64; 3];
    for (i, n) in nums.iter().enumerate() {
        triple[i] = n
            .parse::<u64>()
            .map_err(|_| format!("version 段 {n} 非数字: {v}"))?;
    }
    let prerelease = match v.split_once('-') {
        None => None,
        Some((_, pre)) => {
            if pre.is_empty() || pre.contains('+') {
                let pre = pre.split('+').next().unwrap_or("");
                if pre.is_empty() {
                    return Err(format!("version 预发布段为空: {v}"));
                }
            }
            Some(
                pre.split('.')
                    .map(|seg| match seg.parse::<u64>() {
                        Ok(n) => Ok(PrereleaseId::Numeric(n)),
                        Err(_) => {
                            if seg.is_empty() || !seg.chars().all(|c| c.is_ascii_alphanumeric()) {
                                Err(format!("version 预发布段含非法字符: {seg}（{v}）"))
                            } else {
                                Ok(PrereleaseId::Alpha(seg.to_string()))
                            }
                        }
                    })
                    .collect::<Result<Vec<_>, _>>()?,
            )
        }
    };
    Ok((triple[0], triple[1], triple[2], prerelease))
}

/// semver 比较（semver.org 规则）：release > prerelease；预发布段逐标识符比、
/// 数字 < 字母、短集 < 长集（前缀相等时）。解析失败 = Err。
fn semver_cmp(a: &str, b: &str) -> Result<std::cmp::Ordering, String> {
    use std::cmp::Ordering;
    let (ma, mia, pa, pre_a) = parse_semver(a)?;
    let (mb, mib, pb, pre_b) = parse_semver(b)?;
    let core = (ma, mia, pa).cmp(&(mb, mib, pb));
    if core != Ordering::Equal {
        return Ok(core);
    }
    match (pre_a, pre_b) {
        (None, None) => Ok(Ordering::Equal),
        (Some(_), None) => Ok(Ordering::Less), // release > prerelease
        (None, Some(_)) => Ok(Ordering::Greater),
        (Some(x), Some(y)) => {
            for (ia, ib) in x.iter().zip(y.iter()) {
                let ord = match (ia, ib) {
                    (PrereleaseId::Numeric(na), PrereleaseId::Numeric(nb)) => na.cmp(nb),
                    (PrereleaseId::Numeric(_), PrereleaseId::Alpha(_)) => Ordering::Less,
                    (PrereleaseId::Alpha(_), PrereleaseId::Numeric(_)) => Ordering::Greater,
                    (PrereleaseId::Alpha(xa), PrereleaseId::Alpha(xb)) => xa.cmp(xb),
                };
                if ord != Ordering::Equal {
                    return Ok(ord);
                }
            }
            Ok(x.len().cmp(&y.len()))
        }
    }
}

/// 安装意图（版本守卫产物）。
enum InstallPlan {
    /// 目标不存在——直接落盘。
    Fresh,
    /// 目标存在且版本守卫放行（升级或 force）——换装（.old 备份 + rename）。
    Replace,
}

/// 版本守卫（平台化 P3 · 契约版本化）：目标已装时比较 incoming vs installed——
/// 升级 = Replace；同版本 / 降级 / 任一端 version 缺失或不可解析 = Err；
/// force = true 跳过比较。错误信息始终点名 force 逃生门。
fn plan_install(
    plugins_root: &Path,
    name: &str,
    incoming_version: &str,
    force: bool,
) -> Result<InstallPlan, String> {
    let target = plugins_root.join(name);
    if !target.exists() {
        return Ok(InstallPlan::Fresh);
    }
    if force {
        return Ok(InstallPlan::Replace);
    }
    let manifest_path = target.join("manifest.json");
    if !manifest_path.is_file() {
        return Err(format!(
            "插件已存在且缺 manifest.json（无法比较版本）: {name}——force = true 覆盖"
        ));
    }
    let bytes =
        std::fs::read(&manifest_path).map_err(|e| format!("读取已装 manifest 失败: {e}"))?;
    let old = match parse_manifest_version(&bytes) {
        Ok(v) => v,
        Err(_) => {
            return Err(format!(
                "已装插件缺 version 字段（无法比较）: {name}——force = true 覆盖"
            ));
        }
    };
    match semver_cmp(incoming_version, &old) {
        Ok(std::cmp::Ordering::Greater) => Ok(InstallPlan::Replace),
        Ok(std::cmp::Ordering::Equal) => Err(format!(
            "同版本已安装: {name} {old}——重装请先卸载（force = true 覆盖）"
        )),
        Ok(std::cmp::Ordering::Less) => Err(format!(
            "拒绝降级安装: {name} 请求 {incoming_version} < 已装 {old}（force = true 覆盖）"
        )),
        Err(e) => Err(format!("版本比较失败（拒绝安装）: {e}——force = true 覆盖")),
    }
}

/// 换装（Replace 路径）：target → .old 备份，tmp → target，清 .old。
/// 备份的 manifest.json 先行摘除——任何一步失败留下的 .old-* 目录都不会被
/// 插件索引收录（list_plugin_dirs 只列含 manifest.json 的目录）。
fn replace_existing(tmp: &Path, target: &Path) -> Result<(), String> {
    let old = target.with_extension(format!("old-{}", rand_suffix()));
    std::fs::rename(target, &old)
        .map_err(|e| format!("换装备份失败（rename {target:?} → {old:?}）: {e}"))?;
    let old_manifest = old.join("manifest.json");
    if old_manifest.is_file() {
        if let Err(e) = std::fs::remove_file(&old_manifest) {
            let _ = std::fs::rename(&old, target); // 回滚
            return Err(format!("备份 manifest 摘除失败: {e}"));
        }
    }
    if let Err(e) = std::fs::rename(tmp, target) {
        let _ = std::fs::rename(&old, target); // 回滚
        return Err(format!("换装失败（rename {tmp:?} → {target:?}）: {e}"));
    }
    if let Err(e) = std::fs::remove_dir_all(&old) {
        // 已装成功，旧目录残留是无 manifest 的不可见目录——warn 不阻断
        eprintln!(
            "[plugin_install] 旧版本目录清理失败（残留 {}）: {e}",
            old.display()
        );
    }
    Ok(())
}

/// 卸载：删目录（幂等——不存在 = 成功）。
pub(crate) fn plugin_uninstall(name: &str) -> Result<(), String> {
    if name.trim().is_empty() {
        return Err("插件名不能为空".to_string());
    }
    // 名字是路径段：围栏校验（防 ../ 逃逸——与 PRESET_ID 同款纪律）
    if name.contains("..") || name.contains('/') || name.contains('\\') || name.contains(':') {
        return Err(format!("非法插件名（含路径段/回溯）: {name}"));
    }
    // S1（app shell 件 B，决策 2——数据目录随卸载整体回收）：先把数据目录
    // 挪进 <dataRoot>/.trash（默认安全网——备份一个目录全家走）；失败不
    // 阻断卸载——数据留在原位是安全方向（warn 可见，用户可手清）。
    if let Err(e) = crate::commands::plugin_data::recycle_on_uninstall(name) {
        eprintln!("[plugin_uninstall] 数据目录回收失败（不阻断卸载）: {e}");
    }
    let plugins_root = crate::plugin_assets::plugins_root();
    let dir = plugins_root.join(name);
    // dev link：插件目录只是指向源码的链接——只删链接本身，源码原样保留。
    // 绝不能落到下面的递归删除（Windows 上 remove_dir_all 会跟随 junction）。
    let is_link = read_install_meta(name)
        .as_ref()
        .and_then(|m| m.get("source_kind"))
        .and_then(|v| v.as_str())
        == Some("link");
    if is_link {
        if std::fs::symlink_metadata(&dir).is_err() {
            clear_install_meta(name);
            return Ok(()); // 链接已不在——幂等
        }
        let r = remove_dir_link(&dir);
        clear_install_meta(name);
        return r;
    }
    if !dir.exists() {
        clear_install_meta(name);
        return Ok(()); // 幂等
    }
    // 代码目录也进 .trash（2026-11-24）：卸载删代码不可逆，与数据回收同根
    // （前缀 plugin- 区分）。回收失败降级为直接删除——卸载不因回收入口
    // 失败而阻断（目录残留比卸载假装成功更糟）。
    let r = match crate::commands::plugin_data::recycle_plugin_dir_on_uninstall(name, &dir) {
        Ok(dest) => {
            eprintln!("[plugin_uninstall] 插件目录已回收: {}", dest.display());
            Ok(())
        }
        Err(e) => {
            eprintln!("[plugin_uninstall] 目录回收失败，降级为直接删除: {e}");
            std::fs::remove_dir_all(&dir).map_err(|e| format!("删除 {dir:?} 失败: {e}"))
        }
    };
    clear_install_meta(name);
    r
}

/// 插件目录绝对路径（S4-4 乙机器桥）：manifest.mcpServers 的 stdio command
/// 相对插件目录解析——webview 无盘权，路径解析锚点经本 RPC 暴露。
/// 名字围栏同 uninstall；目录不存在 = 错误（声明 mcpServers 的插件必须已安装）。
pub(crate) fn plugin_dir(name: &str) -> Result<String, String> {
    if name.trim().is_empty() {
        return Err("插件名不能为空".to_string());
    }
    if name.contains("..") || name.contains('/') || name.contains('\\') || name.contains(':') {
        return Err(format!("非法插件名（含路径段/回溯）: {name}"));
    }
    let dir = crate::plugin_assets::plugins_root().join(name);
    if !dir.is_dir() {
        return Err(format!("插件目录不存在: {name}"));
    }
    Ok(dir.to_string_lossy().into_owned())
}

/// 安装来源记录（2026-11-24）：plugins/<安装根>/.meta/<名>.json。
/// 卸载删目录前，诊断面要能回答「这份装自哪里」——源目录 / tarball / registry。
fn install_meta_file(name: &str) -> PathBuf {
    // 安装根下的 .meta/<名>.json（scope 名含 '/'，转义成 __）——不写进插件
    // 目录本身：链接安装的"插件目录"就是源码目录，写进去会污染源码。
    crate::plugin_assets::plugins_root()
        .join(".meta")
        .join(format!("{}.json", name.replace('/', "__")))
}

pub(crate) fn write_install_meta(name: &str, source: &PluginSource) -> Result<(), String> {
    let (kind, location) = match source {
        PluginSource::Registry {
            name: n,
            version,
            registry,
        } => {
            let mut loc = n.clone();
            if let Some(v) = version {
                loc.push('@');
                loc.push_str(v);
            }
            if let Some(reg) = registry {
                loc.push_str(" via ");
                loc.push_str(reg);
            }
            ("registry", loc)
        }
        PluginSource::Tarball(s) => ("tarball", s.clone()),
        PluginSource::LocalDir(p) => ("local_dir", p.display().to_string()),
        PluginSource::Link(p) => ("link", p.display().to_string()),
    };
    let meta = serde_json::json!({
        "source_kind": kind,
        "location": location,
        "installed_at": crate::utils::format_rfc3339(time::OffsetDateTime::now_utc()),
    });
    let text =
        serde_json::to_string_pretty(&meta).map_err(|e| format!("序列化安装来源失败: {e}"))?;
    let file = install_meta_file(name);
    if let Some(parent) = file.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("创建安装来源目录失败: {e}"))?;
    }
    crate::utils::write_atomic(&file.to_string_lossy(), &text)
}

/// 清掉安装来源记录（卸载时调用；不存在 = no-op）。
pub(crate) fn clear_install_meta(name: &str) {
    let _ = std::fs::remove_file(install_meta_file(name));
}

/// 读安装来源（诊断面）。不存在 = None——内置插件/旧版安装/手动放置都没有记录。
pub(crate) fn read_install_meta(name: &str) -> Option<serde_json::Value> {
    if name.trim().is_empty()
        || name.contains("..")
        || name.contains('/')
        || name.contains('\\')
        || name.contains(':')
    {
        return None;
    }
    let file = install_meta_file(name);
    let text = std::fs::read_to_string(file).ok()?;
    serde_json::from_str(&text).ok()
}

/// 启用/禁用：plugins.json 读改写（{"disabled": [...]}——S0 文件形状；
/// C11-2 起同文件可含 {"granted": {...}} 授权段——读改写必须保留该段，
/// 否则一次开关就把用户授权静默抹掉 = 安全回退）。
pub(crate) fn plugin_set_enabled(name: &str, enabled: bool) -> Result<(), String> {
    if name.trim().is_empty() {
        return Err("插件名不能为空".to_string());
    }
    let plugins_root = crate::plugin_assets::plugins_root();
    let file = plugins_root.join("plugins.json");
    // 读（容忍毒化数据：坏 JSON = 空集重建——INVARIANTS #11.2 纪律；
    // 其余顶层键（如 granted）原样保留——只改 disabled 段）
    let mut root: serde_json::Map<String, serde_json::Value> = serde_json::Map::new();
    if let Ok(text) = std::fs::read_to_string(&file) {
        if let Ok(serde_json::Value::Object(map)) = serde_json::from_str::<serde_json::Value>(&text)
        {
            root = map;
        }
    }
    let mut disabled: Vec<String> = root
        .get("disabled")
        .and_then(|d| d.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .filter(|s| !s.is_empty())
                .collect()
        })
        .unwrap_or_default();
    // 改（去重保序）
    disabled.retain(|n| n != name);
    if !enabled {
        disabled.push(name.to_string());
    }
    root.insert("disabled".into(), serde_json::json!(disabled));
    // 写（读改写原子性：先写临时文件再 rename）
    let payload = serde_json::to_string(&serde_json::Value::Object(root))
        .map_err(|e| format!("序列化 plugins.json 失败: {e}"))?;
    let tmp = plugins_root.join(format!(".plugins.json.tmp-{}", rand_suffix()));
    std::fs::write(&tmp, &payload).map_err(|e| format!("写 plugins.json 临时文件失败: {e}"))?;
    std::fs::rename(&tmp, &file).map_err(|e| format!("plugins.json 原子替换失败: {e}"))?;
    Ok(())
}

// ── 辅助 ──

/// 临时目录守卫：作用域退出时若目录仍在（rename 失败路径）则清理。
struct TmpDirGuard<'a>(&'a Path);

impl Drop for TmpDirGuard<'_> {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(self.0);
    }
}

/// 随机后缀（无 rand 依赖——时间戳 + 地址熵）。
fn rand_suffix() -> String {
    let t = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.subsec_nanos())
        .unwrap_or(0);
    format!("{:x}{:x}", t, &t as *const u32 as usize)
}

/// 递归复制目录。
fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    std::fs::create_dir_all(dst).map_err(|e| format!("创建目录 {dst:?} 失败: {e}"))?;
    for entry in walkdir::WalkDir::new(src).min_depth(1).follow_links(false) {
        let entry = entry.map_err(|e| format!("遍历 {src:?} 失败: {e}"))?;
        let rel = entry
            .path()
            .strip_prefix(src)
            .map_err(|e| format!("相对路径计算失败: {e}"))?;
        let dest = dst.join(rel);
        if entry.file_type().is_dir() {
            std::fs::create_dir_all(&dest).map_err(|e| format!("创建目录失败: {e}"))?;
        } else if entry.file_type().is_symlink() {
            return Err(format!(
                "本地目录含符号链接（拒绝复制）: {}",
                entry.path().display()
            ));
        } else {
            std::fs::copy(entry.path(), &dest)
                .map_err(|e| format!("复制 {} 失败: {e}", entry.path().display()))?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 测试隔离辅助：持跨模块 PLUGINS_ROOT 锁（plugin_assets HTTP e2e 同锁
    /// 串行——env 变量进程级，并行 clobber 间歇红）+ 设置 env + 返回临时根。 */
    fn with_plugins_root(
        tag: &str,
    ) -> (
        std::sync::MutexGuard<'static, ()>,
        std::sync::MutexGuard<'static, ()>,
        std::path::PathBuf,
    ) {
        let guard = crate::plugin_assets::PLUGINS_ROOT_TEST_LOCK
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        // 卸载回收会写 HOLOGRAM_PLUGIN_DATA_ROOT —— 与 plugin_data 测试共用
        // 一把锁串行，避免 env 被并发改写导致「数据目录未分配」。
        let data_guard = crate::commands::plugin_data::PLUGIN_DATA_TEST_LOCK
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let tmp = std::env::temp_dir().join(format!(
            "hologram_plugin_install_{tag}_{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).unwrap();
        std::env::set_var("HOLOGRAM_PLUGINS_ROOT", &tmp);
        // 卸载回收（代码目录 → .trash）也走数据根：测试隔离到兄弟临时目录，
        // 否则会把测试插件挪进真实 ~/.lantai/plugins-data/.trash。
        let data_root =
            std::env::temp_dir().join(format!("hologram_plugin_data_{tag}_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&data_root);
        std::fs::create_dir_all(&data_root).unwrap();
        std::env::set_var("HOLOGRAM_PLUGIN_DATA_ROOT", &data_root);
        (guard, data_guard, tmp)
    }

    /// 造一个 npm 形态 tarball（package/ 前缀 + manifest.json + entry.js）。
    fn make_tarball(name: &str, extra: &[(&str, &[u8])]) -> Vec<u8> {
        make_tarball_versioned(name, "1.0.0", extra)
    }

    /// 同上，version 显式（版本守卫测试用）。
    fn make_tarball_versioned(name: &str, version: &str, extra: &[(&str, &[u8])]) -> Vec<u8> {
        let mut builder = tar::Builder::new(Vec::new());
        let manifest = serde_json::json!({ "name": name, "version": version, "entry": "entry.js" });
        let mut add = |path: String, data: Vec<u8>| {
            let mut header = tar::Header::new_gnu();
            header.set_size(data.len() as u64);
            header.set_mode(0o644);
            header.set_cksum();
            builder
                .append_data(&mut header, path, data.as_slice())
                .unwrap();
        };
        add(
            format!("package/manifest.json"),
            manifest.to_string().into_bytes(),
        );
        add(
            "package/entry.js".to_string(),
            b"export default {}".to_vec(),
        );
        for (p, d) in extra {
            add(format!("package/{p}"), d.to_vec());
        }
        builder.into_inner().unwrap()
    }

    fn gz(bytes: Vec<u8>) -> Vec<u8> {
        let mut enc = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
        std::io::Write::write_all(&mut enc, &bytes).unwrap();
        enc.finish().unwrap()
    }

    #[test]
    fn extract_strips_package_prefix_and_reads_entries() {
        let tarball = gz(make_tarball(
            "hello",
            &[("sub/dir/asset.txt", b"asset".as_slice())],
        ));
        let entries = extract_tarball(&tarball).unwrap();
        let paths: Vec<&str> = entries.iter().map(|(p, _)| p.as_str()).collect();
        assert!(paths.contains(&"manifest.json"));
        assert!(paths.contains(&"entry.js"));
        assert!(paths.contains(&"sub/dir/asset.txt"));
        // 前缀已剥：无 package/ 开头
        assert!(entries.iter().all(|(p, _)| !p.starts_with("package/")));
    }

    /// 追加一个「恶意路径」entry：绕过 builder 的路径良民校验（append_data
    /// 会拒绝 ..——那是打包器侧的防护；攻击者手搓 tarball 不经此路径），
    /// 直接写 header 的 name 字段模拟恶意输入。
    fn append_evil_entry(builder: &mut tar::Builder<Vec<u8>>, raw_name: &str, data: &[u8]) {
        let mut header = tar::Header::new_gnu();
        header.set_size(data.len() as u64);
        header.set_mode(0o644);
        header.set_cksum();
        // set_path 是良民 API（会校验）——手工写 name 字段（offset 0，100 字节
        // NUL 填充——ustar 布局）
        let field = header.as_mut_bytes();
        field[..100].fill(0);
        field[..raw_name.len()].copy_from_slice(raw_name.as_bytes());
        header.set_cksum(); // name 变了 → 重算校验和
        builder.append(&mut header, data).unwrap();
    }

    #[test]
    fn extract_rejects_traversal_entries() {
        for bad in ["package/../evil.txt", "../evil.txt", "a/../../b.txt"] {
            let mut builder = tar::Builder::new(Vec::new());
            append_evil_entry(&mut builder, bad, b"evil");
            let raw = builder.into_inner().unwrap();
            let err = extract_tarball(&gz(raw)).unwrap_err();
            assert!(err.contains(".."), "{bad} 应拒绝 .. 段: {err}");
        }
    }

    #[test]
    fn extract_rejects_absolute_and_drive_entries() {
        for bad in [
            "/etc/passwd",
            "package//etc/passwd",
            "package/C:/evil.txt",
            "C:/evil.txt",
        ] {
            let mut builder = tar::Builder::new(Vec::new());
            append_evil_entry(&mut builder, bad, b"x");
            let raw = builder.into_inner().unwrap();
            let result = extract_tarball(&gz(raw));
            assert!(result.is_err(), "{bad} 应被拒绝: {result:?}");
        }
    }

    #[test]
    fn extract_rejects_symlink_entries() {
        let mut builder = tar::Builder::new(Vec::new());
        let mut header = tar::Header::new_gnu();
        header.set_size(0);
        header.set_entry_type(tar::EntryType::Symlink);
        header.set_mode(0o777);
        header.set_cksum();
        builder
            .append_data(&mut header, "package/link", std::io::empty())
            .unwrap();
        let raw = builder.into_inner().unwrap();
        let err = extract_tarball(&gz(raw)).unwrap_err();
        assert!(err.contains("链接"), "应拒绝符号链接: {err}");
    }

    /// local_dir 源位于插件安装根内 → 拒绝（防「卸载删掉唯一一份源码」）。
    #[test]
    fn rejects_local_dir_source_inside_plugins_root() {
        let (_guard, _dguard, tmp) = with_plugins_root("src_fence");
        let inside = tmp.join("would-be-plugin");
        std::fs::create_dir_all(&inside).unwrap();
        std::fs::write(
            inside.join("manifest.json"),
            br#"{"name":"inside","version":"1.0.0","entry":"entry.js"}"#,
        )
        .unwrap();
        let params = serde_json::json!({
            "source_kind": "local_dir",
            "location": inside.to_string_lossy()
        });
        let err = PluginSource::from_params(&params).unwrap_err();
        assert!(err.contains("安装根"), "应拒绝就地安装: {err}");
    }

    /// dev link 安装：plugins 根下建目录链接；卸载只删链接，源码原样保留。
    #[test]
    fn install_link_and_uninstall_keeps_source() {
        let (_guard, _dguard, tmp) = with_plugins_root("link");
        let src =
            std::env::temp_dir().join(format!("hologram_plugin_link_src_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&src);
        std::fs::create_dir_all(&src).unwrap();
        std::fs::write(
            src.join("manifest.json"),
            br#"{"name":"linked","version":"1.0.0","entry":"entry.js"}"#,
        )
        .unwrap();
        std::fs::write(src.join("entry.js"), b"export default {}").unwrap();

        let name = install_from_link(&src, Some("linked".to_string())).unwrap();
        assert_eq!(name, "linked");
        let target = tmp.join("linked");
        assert!(
            target.join("manifest.json").is_file(),
            "链接安装后应能通过链接读到源码 manifest"
        );

        plugin_uninstall("linked").unwrap();
        assert!(
            std::fs::symlink_metadata(&target).is_err(),
            "卸载应删掉链接本身"
        );
        assert!(
            src.join("entry.js").is_file(),
            "卸载绝不能删掉源码目录里的文件"
        );
        let _ = std::fs::remove_dir_all(&src);
    }

    /// 本地目录安装 + 卸载 + 禁用读改写（HOLOGRAM_PLUGINS_ROOT 隔离）。
    #[test]
    fn install_uninstall_set_enabled_roundtrip() {
        let (_guard, _dguard, tmp) = with_plugins_root("roundtrip");
        // 源目录（插件形态）
        let src = tmp.join("src/hello");
        std::fs::create_dir_all(src.join("assets")).unwrap();
        std::fs::write(
            src.join("manifest.json"),
            br#"{"name":"hello","version":"1.0.0","entry":"entry.js"}"#,
        )
        .unwrap();
        std::fs::write(src.join("entry.js"), b"export default {}").unwrap();
        std::fs::write(src.join("assets/x.txt"), b"x").unwrap();
        // plugins 根 = tmp（env 已指）
        let root = tmp.clone();

        // 安装：复制进根 + 原子落盘
        let name = install_from_local_dir(&src, Some("hello".to_string()), false).unwrap();
        assert_eq!(name, "hello");
        assert!(root.join("hello/manifest.json").is_file());
        assert!(root.join("hello/assets/x.txt").is_file());

        // 重名拒绝
        let dup = install_from_local_dir(&src, Some("hello".to_string()), false);
        assert!(dup.is_err(), "重名安装应拒绝");

        // expect_name 不一致拒绝
        let mismatch = install_from_local_dir(&src, Some("other".to_string()), false);
        assert!(mismatch.is_err(), "expect_name 不一致应拒绝");

        // 禁用读改写：plugins.json 落盘 + 幂等 + 毒化容错
        plugin_set_enabled("hello", false).unwrap();
        let text = std::fs::read_to_string(root.join("plugins.json")).unwrap();
        assert!(text.contains("hello"));
        // 重复禁用不重复追加
        plugin_set_enabled("hello", false).unwrap();
        let v: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(root.join("plugins.json")).unwrap())
                .unwrap();
        let count = v["disabled"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|x| x.as_str() == Some("hello"))
            .count();
        assert_eq!(count, 1);
        // 启用 → 移出 disabled
        plugin_set_enabled("hello", true).unwrap();
        let v2: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(root.join("plugins.json")).unwrap())
                .unwrap();
        assert!(v2["disabled"].as_array().unwrap().is_empty());

        // C11-2：granted 授权段在开关读改写中原样保留（抹掉 = 安全回退）
        let granted_json =
            r#"{"disabled":["hello"],"granted":{"hello":["bash","edit"],"other":["web"]}}"#;
        std::fs::write(root.join("plugins.json"), granted_json).unwrap();
        plugin_set_enabled("hello", false).unwrap();
        let v3: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(root.join("plugins.json")).unwrap())
                .unwrap();
        assert_eq!(v3["granted"]["hello"], serde_json::json!(["bash", "edit"]));
        assert_eq!(v3["granted"]["other"], serde_json::json!(["web"]));
        assert!(
            v3["disabled"]
                .as_array()
                .unwrap()
                .iter()
                .any(|x| x.as_str() == Some("hello")),
            "disabled 段仍应按开关语义更新"
        );

        // 卸载：目录挪进 .trash（不是裸删）+ 幂等
        plugin_uninstall("hello").unwrap();
        assert!(!root.join("hello").exists());
        let data_root = std::path::PathBuf::from(
            std::env::var("HOLOGRAM_PLUGIN_DATA_ROOT").expect("测试 helper 应设置数据根"),
        );
        assert!(
            data_root.join(".trash").join("plugin-hello").exists(),
            "卸载应把插件代码目录整体挪进 .trash/plugin-<名>"
        );
        plugin_uninstall("hello").unwrap(); // 幂等
                                            // 非法名拒绝（路径逃逸防护）
        assert!(plugin_uninstall("../evil").is_err());
        assert!(plugin_uninstall("a/b").is_err());

        std::env::remove_var("HOLOGRAM_PLUGINS_ROOT");
        let _ = std::fs::remove_dir_all(&tmp);
    }

    /// plugin_dir（S4-4 乙机器桥）：存在目录返回绝对路径；不存在/非法名拒绝。
    #[test]
    fn plugin_dir_resolves_and_fences() {
        let (_guard, _dguard, tmp) = with_plugins_root("plugindir");
        let src = tmp.join("src/hello");
        std::fs::create_dir_all(&src).unwrap();
        std::fs::write(
            src.join("manifest.json"),
            br#"{"name":"hello","version":"1.0.0","entry":"entry.js"}"#,
        )
        .unwrap();
        let name = install_from_local_dir(&src, Some("hello".to_string()), false).unwrap();

        // 存在 → 绝对路径（含插件名尾段）
        let dir = plugin_dir(&name).unwrap();
        assert!(
            dir.replace('\\', "/").ends_with("/hello"),
            "意外路径: {dir}"
        );
        assert!(std::path::Path::new(&dir).is_dir());

        // 不存在 → 错误（声明 mcpServers 的插件必须已安装）
        assert!(plugin_dir("ghost").is_err());
        // 名字围栏（路径逃逸防护——同 uninstall）
        assert!(plugin_dir("../evil").is_err());
        assert!(plugin_dir("a/b").is_err());
        assert!(plugin_dir("").is_err());

        std::env::remove_var("HOLOGRAM_PLUGINS_ROOT");
        let _ = std::fs::remove_dir_all(&tmp);
    }

    /// tarball 字节安装端到端（内存构造 → 原子落盘 → 重名拒绝）。
    #[test]
    fn install_from_tarball_bytes_atomic() {
        let (_guard, _dguard, tmp) = with_plugins_root("tarball");

        let tarball = gz(make_tarball("acme-tools", &[]));
        let name =
            install_from_tarball_bytes(&tarball, Some("acme-tools".to_string()), false).unwrap();
        assert_eq!(name, "acme-tools");
        assert!(tmp.join("acme-tools/manifest.json").is_file());
        assert!(tmp.join("acme-tools/entry.js").is_file());

        // 重名拒绝（原子性：第二次安装不留垃圾）
        assert!(install_from_tarball_bytes(&tarball, None, false).is_err());
        // 无 .tmp-* 残留（TmpDirGuard 或 rename 已清理）
        let leftovers: Vec<_> = std::fs::read_dir(&tmp)
            .unwrap()
            .filter_map(|e| e.ok())
            .filter(|e| e.file_name().to_string_lossy().starts_with(".tmp-"))
            .collect();
        assert!(leftovers.is_empty(), "临时目录残留: {leftovers:?}");

        // manifest 缺失拒绝
        let mut builder = tar::Builder::new(Vec::new());
        let mut header = tar::Header::new_gnu();
        let data = b"export {}".to_vec();
        header.set_size(data.len() as u64);
        header.set_cksum();
        builder
            .append_data(&mut header, "package/entry.js", data.as_slice())
            .unwrap();
        let no_manifest = gz(builder.into_inner().unwrap());
        assert!(install_from_tarball_bytes(&no_manifest, None, false).is_err());

        std::env::remove_var("HOLOGRAM_PLUGINS_ROOT");
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn registry_tarball_url_construction() {
        assert_eq!(
            registry_tarball_url("hello", "1.0.0", "https://registry.npmjs.org"),
            "https://registry.npmjs.org/hello/-/hello-1.0.0.tgz"
        );
        assert_eq!(
            registry_tarball_url("@acme/tools", "2.1.3", "https://npm.example.com"),
            "https://npm.example.com/@acme/tools/-/tools-2.1.3.tgz"
        );
    }

    #[test]
    fn source_parsing() {
        let p =
            serde_json::json!({ "source_kind": "registry", "name": "hello", "version": "1.0.0" });
        assert!(matches!(
            PluginSource::from_params(&p).unwrap(),
            PluginSource::Registry { ref name, ref version, .. } if name == "hello" && version.as_deref() == Some("1.0.0")
        ));
        let p = serde_json::json!({ "source_kind": "tarball", "location": "C:/x/y.tgz" });
        assert!(
            matches!(PluginSource::from_params(&p).unwrap(), PluginSource::Tarball(ref l) if l == "C:/x/y.tgz")
        );
        let bad = serde_json::json!({ "source_kind": "nope" });
        assert!(PluginSource::from_params(&bad).is_err());
        let missing = serde_json::json!({});
        assert!(PluginSource::from_params(&missing).is_err());
    }

    // ── fetch_source_bytes（网络/文件层分支——S4 测试补欠账）──

    /// 本地 tarball 路径：读文件字节（合法 gz 直接透传——解包校验在 extract）。
    #[tokio::test]
    async fn fetch_source_bytes_local_tarball() {
        let tmp = std::env::temp_dir().join(format!("hologram_fetch_src_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).unwrap();
        let tgz = tmp.join("probe.tgz");
        let payload = gz(make_tarball("hello", &[]));
        std::fs::write(&tgz, &payload).unwrap();
        let bytes = fetch_source_bytes(&PluginSource::Tarball(tgz.to_string_lossy().to_string()))
            .await
            .unwrap();
        assert_eq!(bytes, payload);
        let _ = std::fs::remove_dir_all(&tmp);
    }

    /// 本地 tarball 不存在 → 显式错误（非静默空）。
    #[tokio::test]
    async fn fetch_source_bytes_missing_tarball_errors() {
        let err = fetch_source_bytes(&PluginSource::Tarball("Z:/nope/missing.tgz".to_string()))
            .await
            .unwrap_err();
        assert!(err.contains("不存在"), "缺失文件应显式报错: {err}");
    }

    /// LocalDir 源不走 fetch（内部错误——分发路由在 rpc.rs 的 match）。
    #[tokio::test]
    async fn fetch_source_bytes_local_dir_is_internal_error() {
        let err = fetch_source_bytes(&PluginSource::LocalDir(PathBuf::from(".")))
            .await
            .unwrap_err();
        assert!(err.contains("内部错误"), "LocalDir 应被分发路由拦截: {err}");
    }

    /// registry 源错误面（不可达 registry → 显式错误可见，不 panic）。
    #[tokio::test]
    async fn fetch_source_bytes_registry_unreachable_errors() {
        // 127.0.0.1:1 端口不可达（连接拒绝——不依赖外网）
        let err = fetch_source_bytes(&PluginSource::Registry {
            name: "hello".to_string(),
            version: Some("1.0.0".to_string()),
            registry: Some("http://127.0.0.1:1".to_string()),
        })
        .await
        .unwrap_err();
        assert!(!err.is_empty(), "不可达 registry 必须显式报错: {err}");
    }

    /// copy_dir_recursive：嵌套目录全量复制 + 符号链接拒绝。
    #[test]
    fn copy_dir_recursive_copies_and_rejects_symlink() {
        let tmp = std::env::temp_dir().join(format!("hologram_copy_dir_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        let src = tmp.join("src");
        std::fs::create_dir_all(src.join("a/b")).unwrap();
        std::fs::write(src.join("a/b/x.txt"), b"x").unwrap();
        std::fs::write(src.join("root.txt"), b"r").unwrap();
        let dst = tmp.join("dst");
        copy_dir_recursive(&src, &dst).unwrap();
        assert!(dst.join("a/b/x.txt").is_file());
        assert!(dst.join("root.txt").is_file());
        // 符号链接拒绝（tar-slip 同族攻击面：链接落盘指向外部）
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink("/etc", src.join("evil-link")).unwrap();
            let err = copy_dir_recursive(&src, &tmp.join("dst2")).unwrap_err();
            assert!(err.contains("符号链接"), "应拒绝符号链接: {err}");
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            // junction 无需特权（mklink /J）——junction_escape_rejected 同款先例
            let outside = tmp.join("outside");
            std::fs::create_dir_all(&outside).unwrap();
            let link = src.join("evil-link");
            let status = std::process::Command::new("cmd")
                .args(["/C", "mklink", "/J"])
                .arg(&link)
                .arg(&outside)
                .creation_flags(crate::utils::HIDDEN_CONSOLE)
                .output();
            if let Ok(st) = status {
                if st.status.success() {
                    let err = copy_dir_recursive(&src, &tmp.join("dst2")).unwrap_err();
                    assert!(
                        err.contains("符号链接") || err.contains("链接"),
                        "应拒绝链接: {err}"
                    );
                }
                // 沙箱建不了 junction 时跳过（链接面已由 walkdir follow_links(false)
                // + 显式 is_symlink 分支守护——plugin_assets 的 junction 测试同款处理）
            }
        }
        let _ = std::fs::remove_dir_all(&tmp);
    }

    // ── 版本守卫（平台化 P3 · 契约版本化）──

    #[test]
    fn semver_cmp_orders_core_patch_and_major() {
        use std::cmp::Ordering;
        assert_eq!(semver_cmp("1.0.0", "1.0.0"), Ok(Ordering::Equal));
        assert_eq!(semver_cmp("1.0.1", "1.0.0"), Ok(Ordering::Greater));
        assert_eq!(semver_cmp("1.2.3", "1.10.0"), Ok(Ordering::Less)); // 数值比不是字典比
        assert_eq!(semver_cmp("2.0.0", "1.9.9"), Ok(Ordering::Greater));
    }

    #[test]
    fn semver_cmp_orders_prerelease_by_semver_rules() {
        use std::cmp::Ordering;
        // release > prerelease
        assert_eq!(semver_cmp("1.0.0", "1.0.0-alpha"), Ok(Ordering::Greater));
        // 数字段数值比且 < 字母段；字母段字典序
        assert_eq!(
            semver_cmp("1.0.0-alpha.1", "1.0.0-alpha"),
            Ok(Ordering::Greater)
        );
        assert_eq!(
            semver_cmp("1.0.0-alpha.2", "1.0.0-alpha.10"),
            Ok(Ordering::Less)
        );
        assert_eq!(semver_cmp("1.0.0-alpha", "1.0.0-beta"), Ok(Ordering::Less));
        assert_eq!(semver_cmp("1.0.0-1", "1.0.0-alpha"), Ok(Ordering::Less));
        // 前缀相等的短集 < 长集
        assert_eq!(
            semver_cmp("1.0.0-alpha", "1.0.0-alpha.1"),
            Ok(Ordering::Less)
        );
    }

    #[test]
    fn semver_cmp_rejects_unparseable() {
        for bad in ["", "abc", "1.2", "1.2.x", "1.2.3-!", ".."] {
            assert!(semver_cmp(bad, "1.0.0").is_err(), "{bad:?} 应拒绝");
        }
    }

    /// 本地目录升级 = 原子换装；降级/同版本拒绝；force 逃生。
    #[test]
    fn install_version_guard_upgrade_downgrade_force() {
        let (_guard, _dguard, tmp) = with_plugins_root("version-guard");
        let root = tmp.clone();
        let make_src = |ver: &str| {
            let dir = tmp.join(format!("src-{ver}"));
            std::fs::create_dir_all(&dir).unwrap();
            std::fs::write(
                dir.join("manifest.json"),
                format!(r#"{{"name":"hello","version":"{ver}","entry":"entry.js"}}"#),
            )
            .unwrap();
            std::fs::write(dir.join("entry.js"), format!("// {ver}")).unwrap();
            dir
        };

        // 首装 1.0.0 → Fresh
        let v1 = make_src("1.0.0");
        install_from_local_dir(&v1, Some("hello".to_string()), false).unwrap();
        assert!(root.join("hello/manifest.json").is_file());

        // 升级 2.0.0 → 换装成功，manifest 已是新版本，根下无残留含 manifest 的备份目录
        let v2 = make_src("2.0.0");
        install_from_local_dir(&v2, Some("hello".to_string()), false).unwrap();
        let manifest = std::fs::read_to_string(root.join("hello/manifest.json")).unwrap();
        assert!(
            manifest.contains("2.0.0"),
            "升级后 manifest 应为新版本: {manifest}"
        );
        assert!(
            root.join("hello/entry.js").is_file(),
            "entry.js 应为新内容面"
        );
        let leftovers: Vec<String> = std::fs::read_dir(&root)
            .unwrap()
            .filter_map(|e| e.ok())
            .map(|e| e.file_name().to_string_lossy().to_string())
            .filter(|n| n.starts_with("hello.old"))
            .collect();
        assert!(leftovers.is_empty(), "换装备份目录应清干净: {leftovers:?}");

        // 降级 1.0.0 → 拒绝且已装面不被破坏
        let err = install_from_local_dir(&v1, Some("hello".to_string()), false).unwrap_err();
        assert!(err.contains("降级"), "应拒绝降级: {err}");
        let manifest = std::fs::read_to_string(root.join("hello/manifest.json")).unwrap();
        assert!(
            manifest.contains("2.0.0"),
            "拒绝降级后已装面不变: {manifest}"
        );

        // 同版本 → 拒绝
        let err = install_from_local_dir(&v2, Some("hello".to_string()), false).unwrap_err();
        assert!(err.contains("同版本"), "同版本重装应拒绝: {err}");

        // force = true → 同版本覆盖放行
        install_from_local_dir(&v2, Some("hello".to_string()), true).unwrap();
        assert!(root.join("hello/manifest.json").is_file());
        let _ = std::fs::remove_dir_all(&tmp);
    }

    /// tarball 路径同守卫：升级换装 + 降级拒绝；manifest 缺 version = 拒绝。
    #[test]
    fn install_version_guard_tarball_path() {
        let (_guard, _dguard, tmp) = with_plugins_root("version-guard-tarball");
        let root = tmp.clone();
        let v1 = gz(make_tarball_versioned("acme-tools", "1.0.0", &[]));
        install_from_tarball_bytes(&v1, Some("acme-tools".to_string()), false).unwrap();

        // 升级 2.0.0 tarball → 换装
        let v2 = gz(make_tarball_versioned("acme-tools", "2.0.0", &[]));
        install_from_tarball_bytes(&v2, Some("acme-tools".to_string()), false).unwrap();
        let manifest = std::fs::read_to_string(root.join("acme-tools/manifest.json")).unwrap();
        assert!(
            manifest.contains("2.0.0"),
            "升级后 manifest 应为新版本: {manifest}"
        );

        // 降级拒绝
        let err =
            install_from_tarball_bytes(&v1, Some("acme-tools".to_string()), false).unwrap_err();
        assert!(err.contains("降级"), "应拒绝降级: {err}");

        // 手工造缺 version 的 tarball → 拒绝（不猜）
        let mut builder = tar::Builder::new(Vec::new());
        let mut header = tar::Header::new_gnu();
        let data = br#"{"name":"acme-tools","entry":"entry.js"}"#;
        header.set_size(data.len() as u64);
        header.set_mode(0o644);
        header.set_cksum();
        builder
            .append_data(&mut header, "package/manifest.json", data.as_slice())
            .unwrap();
        let mut entry_header = tar::Header::new_gnu();
        entry_header.set_size(2);
        entry_header.set_mode(0o644);
        entry_header.set_cksum();
        builder
            .append_data(&mut entry_header, "package/entry.js", b"{}".as_slice())
            .unwrap();
        let no_version = gz(builder.into_inner().unwrap());
        let err = install_from_tarball_bytes(&no_version, Some("acme-tools".to_string()), false)
            .unwrap_err();
        assert!(err.contains("version"), "缺 version 应拒绝: {err}");
        let _ = std::fs::remove_dir_all(&tmp);
    }
}
