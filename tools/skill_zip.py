#!/usr/bin/env python3
# 用标准库生成可以独立检查的技能包，普通使用和网页构建不依赖 Python。
import argparse
import hashlib
import io
from pathlib import Path
from zipfile import ZIP_STORED, ZipFile, ZipInfo

# ZIP 顶层保留技能名，用户解压一次即可得到完整文件夹。
BASE = Path(__file__).resolve().parents[1]
NAME = "id-sheet-check"
SOURCE = BASE / "skills" / NAME
DEST = BASE / "docs" / (NAME + ".zip")
MEMBERS = ("SKILL.md", "agents/openai.yaml", "scripts/check.mjs", "scripts/column.mjs", "scripts/rules.mjs")


# 只读固定文件，换行与 Git 仓库一致。不处理工作目录中的客户样本或隐藏文件。
def inputs():
    # 工作副本必须是普通文件，不能从仓库外引入任意源文件。
    entries = {}
    # 只打包预先列出的五个固定成员。
    for name in MEMBERS:
        # 按允许清单逐一验证，不遍历其他目录。
        file = SOURCE / name
        # 遇到替身路径或缺失文件立即终止，不能导出不完整的技能。
        if file.is_symlink() or file.resolve() != file or not file.is_file():
            # 只提供固定文件名，不暴露机器绝对路径。
            raise ValueError("Expected a regular file: " + name)
        content = file.read_bytes().replace(b"\r\n", b"\n")
        # 拒绝空文件、非 UTF-8 或字节顺序标记。
        if not content.decode("utf-8") or content.startswith(b"\xef\xbb\xbf"):
            raise ValueError("Invalid text: " + name)
        entries[NAME + "/" + name] = content
    # 单独安装后也必须与当前网页的完整模型完全一致。
    if entries[NAME + "/scripts/rules.mjs"] != (BASE / "collision/rules.mjs").read_bytes().replace(b"\r\n", b"\n"):
        raise ValueError("The portable rule set differs from the browser.")
    return entries


# 固定条目顺序、权限、时间戳和存储方式，避免 ZIP 因时区、机器或 zlib 版本不同而改变。
def pack(entries):
    # 总计只有数十 KiB 的纯文本，存储模式可跨平台复现。
    buffer = io.BytesIO()
    with ZipFile(buffer, "w") as data:
        # 重建时不使用本机用户名称、访问路径或修改日期。
        for name, content in entries.items():
            # 检查脚本通过 node 调用，无须为任何文件设置可执行位。
            entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            entry.compress_type = ZIP_STORED
            data.writestr(entry, content)
    # 读回条目、CRC 和内容，损坏时不制作发行包。
    buffer.seek(0)
    with ZipFile(buffer) as check:
        # 完整目录与源文件必须一致。
        if check.namelist() != list(entries) or check.testzip() is not None:
            raise ValueError("Invalid ZIP directory")
        # 文件名和校验码通过后还要确认内容一致。
        for name in check.namelist():
            # 核验每一个字节，杜绝遗漏或夹带真实文件。
            if check.read(name) != entries[name]:
                raise ValueError("Unexpected member: " + name)
    return buffer.getvalue()


# 默认只检查文件；只有显式传入 --write 才重新构建当前仓库中固定路径的派生文件。
def main():
    # 单一可选的本地写包动作。
    args = argparse.ArgumentParser()
    args.add_argument("--write", action="store_true", help="Refresh docs/id-sheet-check.zip")
    data = pack(inputs())
    # 不跟随目标链接，防止把导出物写到其他路径。
    if DEST.is_symlink() or DEST.resolve() != DEST:
        raise ValueError("Expected a local ZIP path")
    # 不带参数时只比对包内容，不覆盖现有文件。
    if args.parse_args().write:
        # 这是唯一会写入的文件。
        DEST.write_bytes(data)
    # 缺少发行包或发行包与脚本不一致时返回错误。
    if not DEST.is_file() or DEST.read_bytes() != data:
        raise ValueError("Run with --write to refresh the download")
    print(hashlib.sha256(data).hexdigest(), DEST.name)


# 导入模块时不执行任何磁盘读写。
if __name__ == "__main__":
    main()
