# Project implementation rules

- Section-only strategy generation uses the Lovable AI Gateway SDK inside the existing generation function, with shared writing instructions and validated section schemas; this keeps analysis rules consistent without generating unrelated sections.
- Section regeneration updates Markdown and presentation data atomically with a compare-and-swap check; this preserves unrelated content and rejects concurrent edits instead of overwriting them.