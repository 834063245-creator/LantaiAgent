# Third-Party Notices

Lantai incorporates the following third-party open source software.
This file fulfills the attribution requirements of the MIT License and other
applicable open source licenses.

---

## 1. Bundled Dynamic Libraries (engine/)

These `.dll` files are distributed as part of the Lantai repository and binary release.

### 1.1 tree-sitter-kotlin.dll

- **Version**: 1.2.0 (pinned in `engine/grammars/grammars.lock`)
- **Source**: https://github.com/tree-sitter-grammars/tree-sitter-kotlin
- **License**: MIT
- **Usage**: Kotlin syntax parsing (dynamic grammar loaded at runtime)

```
MIT License

Copyright (c) Tree-sitter Kotlin Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### 1.2 tree-sitter-markdown.dll

- **Version**: 0.5.4 (pinned in `engine/grammars/grammars.lock`)
- **Source**: https://github.com/tree-sitter-grammars/tree-sitter-markdown
- **License**: MIT
- **Usage**: Markdown syntax parsing (dynamic grammar loaded at runtime)

```
MIT License

Copyright (c) Tree-sitter Markdown Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### 1.3 tree-sitter-toml.dll

- **Version**: 0.7.0 (pinned in `engine/grammars/grammars.lock`)
- **Source**: https://github.com/tree-sitter-grammars/tree-sitter-toml
- **License**: MIT
- **Usage**: TOML syntax parsing (dynamic grammar loaded at runtime)

```
MIT License

Copyright (c) Tree-sitter TOML Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### 1.4 onnxruntime.dll

- **Version**: 1.32.0 (Windows x64 CPU; official `onnxruntime-win-x64-1.32.0.zip`, `lib/onnxruntime.dll`)
- **Source**: https://github.com/microsoft/onnxruntime/releases/tag/v1.32.0
- **License**: MIT
- **Usage**: MiniLM ONNX embedding inference (loaded dynamically by the `ort` crate)
- **Artifact SHA-256**: `348c3d29d6995eee37e3451825eaddb7ea7400be3afda6ca2286b12bc775f042`
- **File version**: `1.32.0.20261112.3.fab30a4`
- **Additional notices**: [`docs/onnxruntime-ThirdPartyNotices-1.32.0.txt`](docs/onnxruntime-ThirdPartyNotices-1.32.0.txt)
  (verbatim upstream `ThirdPartyNotices.txt` from the official archive)

```
MIT License

Copyright (c) Microsoft Corporation

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 2. Static-Linked Rust Crates (compiled into hologram-engine.exe)

All crates sourced from [crates.io](https://crates.io). Each is listed with its license.

### 2.1 Tree-sitter Grammar Crates (26 languages · MIT)

These crates provide syntax parsing for their respective languages.
Each is copyright by its contributors and licensed under MIT.

| Crate | Version | Source Repository |
|-------|---------|-------------------|
| tree-sitter (core) | 0.25 | https://github.com/tree-sitter/tree-sitter |
| tree-sitter-language | 0.1 | https://github.com/tree-sitter/tree-sitter |
| tree-sitter-bash | 0.25 | https://github.com/tree-sitter/tree-sitter-bash |
| tree-sitter-c | 0.23 | https://github.com/tree-sitter/tree-sitter-c |
| tree-sitter-c-sharp | 0.23 | https://github.com/tree-sitter/tree-sitter-c-sharp |
| tree-sitter-cpp | 0.23 | https://github.com/tree-sitter/tree-sitter-cpp |
| tree-sitter-css | 0.25 | https://github.com/tree-sitter/tree-sitter-css |
| tree-sitter-dart | 0.2 | https://github.com/tree-sitter/tree-sitter-dart |
| tree-sitter-elixir | 0.3 | https://github.com/tree-sitter/tree-sitter-elixir |
| tree-sitter-erlang | 0.19 | https://github.com/tree-sitter/tree-sitter-erlang |
| tree-sitter-go | 0.23 | https://github.com/tree-sitter/tree-sitter-go |
| tree-sitter-haskell | 0.23 | https://github.com/tree-sitter/tree-sitter-haskell |
| tree-sitter-html | 0.23 | https://github.com/tree-sitter/tree-sitter-html |
| tree-sitter-java | 0.23 | https://github.com/tree-sitter/tree-sitter-java |
| tree-sitter-javascript | 0.23 | https://github.com/tree-sitter/tree-sitter-javascript |
| tree-sitter-json | 0.24 | https://github.com/tree-sitter/tree-sitter-json |
| tree-sitter-lua | 0.2 | https://github.com/tree-sitter/tree-sitter-lua |
| tree-sitter-nix | 0.3 | https://github.com/tree-sitter/tree-sitter-nix |
| tree-sitter-ocaml | 0.25 | https://github.com/tree-sitter/tree-sitter-ocaml |
| tree-sitter-php | 0.24 | https://github.com/tree-sitter/tree-sitter-php |
| tree-sitter-python | 0.23 | https://github.com/tree-sitter/tree-sitter-python |
| tree-sitter-r | 1.2 | https://github.com/tree-sitter/tree-sitter-r |
| tree-sitter-ruby | 0.23 | https://github.com/tree-sitter/tree-sitter-ruby |
| tree-sitter-rust | 0.23 | https://github.com/tree-sitter/tree-sitter-rust |
| tree-sitter-scala | 0.26 | https://github.com/tree-sitter/tree-sitter-scala |
| tree-sitter-swift | 0.7 | https://github.com/tree-sitter/tree-sitter-swift |
| tree-sitter-typescript | 0.23 | https://github.com/tree-sitter/tree-sitter-typescript |
| tree-sitter-yaml | 0.7 | https://github.com/tree-sitter/tree-sitter-yaml |
| tree-sitter-zig | 1.1 | https://github.com/tree-sitter/tree-sitter-zig |

> All tree-sitter crates listed above are licensed under the **MIT License**.
> Copyright held by their respective contributors. The full MIT license text
> applies to each — see Section 4 below.

### 2.2 rusqlite (bundled SQLite)

- **Crate**: rusqlite v0.31 (features: bundled)
- **License**: MIT
- **Note**: The `bundled` feature compiles and statically links SQLite3.
  SQLite itself is in the **public domain** (https://sqlite.org/copyright.html).

```
MIT License — Copyright (c) The rusqlite Developers

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### 2.3 mimalloc

- **Crate**: mimalloc v3 (v3.7)
- **Source**: https://github.com/microsoft/mimalloc
- **License**: MIT

```
MIT License — Copyright (c) 2018-2026 Microsoft Corporation, Daan Leijen

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### 2.4 USearch

- **Crate**: usearch v2.25
- **Source**: https://github.com/unum-cloud/usearch
- **License**: Apache-2.0

```
Apache License, Version 2.0 — Copyright (c) Unum Cloud

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```

### 2.5 libloading

- **Crate**: libloading v0.8
- **Source**: https://github.com/nagisa/rust_libloading
- **License**: ISC

```
ISC License — Copyright (c) 2015, Simonas Kazlauskas

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```

### 2.6 Other Rust Crates

The following crates are also statically linked. All are sourced from crates.io
and used under their respective licenses (MIT, Apache-2.0, or dual MIT/Apache-2.0).

| Crate | Version | License |
|-------|---------|---------|
| serde | 1 | MIT / Apache-2.0 |
| serde_json | 1 | MIT / Apache-2.0 |
| tokio | 1 | MIT |
| rayon | 1.10 | MIT / Apache-2.0 |
| time | 0.3 | MIT / Apache-2.0 |
| parking_lot | 0.12 | MIT / Apache-2.0 |
| regex | 1 | MIT / Apache-2.0 |
| walkdir | 2 | MIT |
| rand | 0.8 | MIT / Apache-2.0 |
| notify | 6 | CC0-1.0 |
| tracing | 0.1 | MIT |
| tracing-subscriber | 0.3 | MIT |
| tracing-appender | 0.2 | MIT |
| streaming-iterator | 0.1 | MIT |
| postcard | 1.2 | MIT / Apache-2.0 |
| serde-saphyr | 3.2 | MIT / Apache-2.0 |

---

## 3. Tauri Shell Dependencies (src-tauri/)

These crates power the desktop application shell. All sourced from crates.io.

| Crate | Version | License |
|-------|---------|---------|
| tauri | 2 | MIT / Apache-2.0 |
| tauri-build | 2 | MIT / Apache-2.0 |
| tauri-plugin-dialog | 2 | MIT / Apache-2.0 |
| ureq | 2 | MIT / Apache-2.0 |
| glob | 0.3 | MIT / Apache-2.0 |
| url | 2 | MIT / Apache-2.0 |
| portable-pty | 0.8 | MIT |
| base64 | 0.22 | MIT / Apache-2.0 |

---

## 4. Bundled Application Binaries

Binaries shipped alongside the desktop application itself (not part of the graph
engine). Fetched at build time and verified by SHA-256; **not** committed to git.

### 4.1 OfficeCLI (`officecli.exe`)

- **Source**: <https://github.com/iOfficeAI/OfficeCLI>
- **Version**: 1.0.169 (pinned)
- **License**: Apache-2.0
- **Usage**: backend for the built-in `office(action, …)` domain tool — reads and
  writes `.docx` / `.xlsx` / `.pptx`. Fetched by `scripts/fetch-officecli.mjs`
  (pinned version + SHA-256 verified, atomic placement), bundled via
  `tauri.conf.json` `bundle.resources`, and installed next to the application
  executable.
- **Pinned artifact**: `officecli-win-x64.exe`,
  SHA-256 `a6c0bf845b0e3328b3d60290624d30084cd76f1edaad2a19db722acddf820936`
- **Full license text**: [`docs/officecli-LICENSE-APACHE-2.0.txt`](docs/officecli-LICENSE-APACHE-2.0.txt)
- **Copyright / NOTICE**: upstream `NOTICE` (v1.0.169), reproduced verbatim:

  ```
  OfficeCLI
  Copyright 2026 OfficeCLI (https://OfficeCLI.AI)

  Created and maintained by goworm.

  This product is licensed under the Apache License, Version 2.0.
  You may obtain a copy of the License in the LICENSE file or at
  http://www.apache.org/licenses/LICENSE-2.0

  This NOTICE file is part of the required attribution under
  Section 4 of the Apache License, Version 2.0. Redistributions
  of this work, with or without modification, must retain this
  notice.
  ```

---

## 5. MIT License (Full Text)

The MIT License is referenced throughout this file. The complete text is:

```
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

*This file was generated on 2026-07-08. To update: review Cargo.lock and engine/grammars/
for new or changed dependencies.*
