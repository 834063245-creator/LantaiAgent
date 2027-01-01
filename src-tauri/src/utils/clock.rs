// Copyright (c) 2026 Wenbing Jing. MIT License.
// SPDX-License-Identifier: MIT

//! 时间统一入口（chrono → time 迁移后的格式契约）。
//!
//! 这里只保留壳层真正需要的几种格式；本地时区读不到时退回 UTC，不阻断启动/审计。

use time::format_description::well_known::Rfc3339;
use time::macros::format_description;
use time::{OffsetDateTime, UtcOffset};

/// 将任意时刻转换为当前系统本地时区；偏移读取失败则保持原偏移。
pub(crate) fn to_local(dt: OffsetDateTime) -> OffsetDateTime {
    match UtcOffset::local_offset_at(dt) {
        Ok(offset) => dt.to_offset(offset),
        Err(_) => dt,
    }
}

/// 当前本地时间（系统时区不可用时退回 UTC）。
pub(crate) fn local_now() -> OffsetDateTime {
    to_local(OffsetDateTime::now_utc())
}

/// UTC 时间 `YYYY-MM-DDTHH:MM:SSZ`（审计/落盘用的秒精度 ISO 时间）。
pub(crate) fn now_iso_z() -> String {
    format_utc_secs_z(OffsetDateTime::now_utc())
}

/// 指定时刻 → `YYYY-MM-DDTHH:MM:SSZ`（与前端 savedAt 同形）。
pub(crate) fn format_utc_secs_z(dt: OffsetDateTime) -> String {
    dt.to_offset(UtcOffset::UTC)
        .format(&format_description!(
            "[year]-[month]-[day]T[hour]:[minute]:[second]Z"
        ))
        .expect("constant UTC timestamp format")
}

/// 指定时刻的 RFC3339 文本（保留原偏移；UTC 输出 Z）。
pub(crate) fn format_rfc3339(dt: OffsetDateTime) -> String {
    dt.format(&Rfc3339).expect("constant RFC3339 format")
}

/// 当前本地日期 `YYYYMMDD`（审计文件名）。
pub(crate) fn local_day_compact() -> String {
    local_now()
        .format(&format_description!("[year][month][day]"))
        .expect("constant local date format")
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::macros::datetime;

    #[test]
    fn fixed_timestamps_match_existing_formats() {
        let utc = datetime!(2026-10-12 14:33:05 UTC);
        assert_eq!(format_utc_secs_z(utc), "2026-10-12T14:33:05Z");
        assert_eq!(format_rfc3339(utc), "2026-10-12T14:33:05Z");

        let local = datetime!(2026-10-12 22:33:05 +08:00);
        assert_eq!(
            local
                .format(&format_description!(
                    "[year]-[month]-[day]T[hour]:[minute]:[second].[subsecond digits:3][offset_hour sign:mandatory]:[offset_minute]"
                ))
                .unwrap(),
            "2026-10-12T22:33:05.000+08:00"
        );
        assert_eq!(format_rfc3339(local), "2026-10-12T22:33:05+08:00");
    }
}
