(function attachCleanupCore(root) {
  const settingsStore = root.StockAssetCleanupSettings;
  const DEFAULT_VECTEEZY_SOURCE = settingsStore
    ? settingsStore.getDefaultSource()
    : {
      id: "vecteezy",
      name: "Vecteezy",
      sourceTag: "source:vecteezy",
      namePrefix: "vecteezy_",
      filenameParse: {
        delimiter: "_",
        segments: [
          { field: "source", position: 0, literal: "vecteezy" },
          { field: "slug", position: 1, through: -2 },
          { field: "sourceId", position: -1, format: "numeric" }
        ]
      },
      urlTemplates: {
        vector: "https://www.vecteezy.com/vector-art/{sourceId}",
        photo: "https://www.vecteezy.com/photo/{sourceId}"
      },
      notesTemplate: "sourceID: {sourceId}\ncreator: {creator}\nsourceURL: {sourceUrl}",
      match: {
        pattern: "(?:^|_)vecteezy_([a-z0-9_]+?)_(\\d{5,})(?:_|$)",
        flags: "i"
      }
    };

  const VECTOR_EXTS = new Set(["eps", "ai", "svg"]);
  const PREVIEW_EXTS = new Set(["jpg", "jpeg", "png", "webp"]);
  const LICENSE_EXTS = new Set(["pdf", "doc", "docx", "txt", "rtf", "md"]);
  const PROTECTED_TAGS = new Set(["status:keep", "asset:stock-photo"]);
  const VECTEEZY_SOURCE_TAG = DEFAULT_VECTEEZY_SOURCE.sourceTag;
  const DEFAULT_DESTINATIONS = settingsStore
    ? settingsStore.DEFAULT_DESTINATIONS
    : {
      vector: { folderId: "MQPHWE550BLSB", folderName: "/Resources/Stock Vectors/" },
      photo: { folderId: "MQPHW66WZ78GG", folderName: "/Resources/Stock Photos/" }
    };
  const STOCK_VECTORS_FOLDER_ID = DEFAULT_DESTINATIONS.vector.folderId;
  const STOCK_VECTORS_FOLDER_NAME = DEFAULT_DESTINATIONS.vector.folderName;
  const STOCK_PHOTOS_FOLDER_ID = DEFAULT_DESTINATIONS.photo.folderId;
  const STOCK_PHOTOS_FOLDER_NAME = DEFAULT_DESTINATIONS.photo.folderName;
  const REPORT_VERSION = 3;
  const MANAGED_NOTE_KEYS = new Set(["sourceid", "creator", "sourceurl"]);

  const CLEANUP_MODES = {
    vector: {
      trashPreviews: true,
      moveReason: "move-remaining-vector-to-stock-vectors",
      moveAppliesTo: "non-trash vector/source items remaining in the scanned folder"
    },
    photo: {
      trashPreviews: false,
      moveReason: "move-remaining-photo-to-stock-photos",
      moveAppliesTo: "non-trash photo items remaining in the scanned folder"
    }
  };

  function resolveDestinations(options) {
    const input = options && options.destinations ? options.destinations : null;
    if (settingsStore) return settingsStore.normalizeDestinations(input || DEFAULT_DESTINATIONS);
    const normalized = input || DEFAULT_DESTINATIONS;
    return {
      vector: {
        folderId: String(normalized.vector && normalized.vector.folderId || STOCK_VECTORS_FOLDER_ID),
        folderName: String(normalized.vector && normalized.vector.folderName || STOCK_VECTORS_FOLDER_NAME)
      },
      photo: {
        folderId: String(normalized.photo && normalized.photo.folderId || STOCK_PHOTOS_FOLDER_ID),
        folderName: String(normalized.photo && normalized.photo.folderName || STOCK_PHOTOS_FOLDER_NAME)
      }
    };
  }

  function resolveModePolicy(mode, destinations) {
    const base = CLEANUP_MODES[mode] || CLEANUP_MODES.vector;
    const destination = destinations[mode] || destinations.vector;
    return {
      ...base,
      destinationFolderId: destination.folderId,
      destinationFolderName: destination.folderName
    };
  }

  function buildMoveDisabledReason(destinationFolderName) {
    const label = destinationFolderName || "the configured destination folder";
    return `You are scanning the destination folder itself. Select a source/import folder to move items into ${label}.`;
  }

  function isScanningDestinationFolder(selectedFolderId, destinationFolderId) {
    return Boolean(selectedFolderId && destinationFolderId && selectedFolderId === destinationFolderId);
  }

  function extOf(item) {
    return String(item.ext || "").replace(/^\./, "").toLowerCase();
  }

  function normalizeName(name) {
    return String(name || "")
      .replace(/\.[a-z0-9]+$/i, "")
      .replace(/[_\s-]+/g, "_")
      .replace(/_{2,}/g, "_")
      .replace(/^_+|_+$/g, "")
      .toLowerCase();
  }

  function normalizeSource(source) {
    if (settingsStore) return settingsStore.normalizeSource(source);
    return source || DEFAULT_VECTEEZY_SOURCE;
  }

  function resolveSource(options) {
    if (options && options.source) return normalizeSource(options.source);
    return normalizeSource(DEFAULT_VECTEEZY_SOURCE);
  }

  function resolveAcknowledgementTag(options) {
    return String(options && options.acknowledgementTag || "").trim();
  }

  function stripExtension(name) {
    return String(name || "").replace(/\.[a-z0-9]+$/i, "");
  }

  function splitFilenameTokens(name, delimiter) {
    const base = stripExtension(name);
    if (!base) return [];
    return base.split(delimiter).filter(Boolean);
  }

  function resolveTokenIndex(position, length) {
    const pos = Number(position);
    if (pos === -1) return length - 1;
    if (pos < 0) return length + pos;
    return pos;
  }

  function tokenMatchesFormat(token, format) {
    if (!format || format === "any") return true;
    if (format === "numeric") return /^\d+$/.test(token);
    if (format === "alphanumeric") return /^[a-z0-9]+$/i.test(token);
    if (format === "lowercase") return /^[a-z]+$/.test(token);
    if (format === "unsplashId") return /^[a-z0-9]{5,}$/i.test(token) && /[A-Z]/.test(token);
    return true;
  }

  function tokensRangeMatchFormat(tokens, start, end, format) {
    for (let index = start; index <= end; index += 1) {
      if (!tokenMatchesFormat(tokens[index], format)) return false;
    }
    return true;
  }

  function emptyParse(issues) {
    return {
      sourceId: null,
      creator: null,
      source: null,
      slug: null,
      matches: false,
      issues: issues || []
    };
  }

  function joinTokens(tokens, start, end, delimiter) {
    if (start > end || start < 0 || end >= tokens.length) return "";
    return tokens.slice(start, end + 1).join(delimiter);
  }

  function parseFilenameStructured(name, profile) {
    const parseConfig = profile.filenameParse;
    if (!parseConfig || !Array.isArray(parseConfig.segments) || !parseConfig.segments.length) {
      return emptyParse(["missing-filename-layout"]);
    }

    const delimiter = parseConfig.delimiter || "_";
    const tokens = splitFilenameTokens(name, delimiter);
    if (tokens.length < 2) return emptyParse(["too-few-filename-segments"]);

    const result = { sourceId: null, creator: null, source: null, slug: null, matches: true, issues: [] };
    const claimed = new Set();

    for (const segment of parseConfig.segments) {
      if (segment.position === "middle") {
        const start = 1;
        const end = tokens.length - 2;
        if (end < start) {
          result.matches = false;
          result.issues.push("invalid-middle-segment-range");
          break;
        }
        if (segment.format && !tokensRangeMatchFormat(tokens, start, end, segment.format)) {
          result.matches = false;
          result.issues.push(`invalid-${segment.field}-format`);
          break;
        }
        const value = joinTokens(tokens, start, end, delimiter);
        if (segment.field === "slug") result.slug = value;
        else if (segment.field === "creator") result.creator = value;
        continue;
      }

      if (segment.through !== undefined && segment.through !== null) {
        const start = resolveTokenIndex(segment.position, tokens.length);
        const end = resolveTokenIndex(segment.through, tokens.length);
        if (start < 0 || end < start || end >= tokens.length) {
          result.matches = false;
          result.issues.push(`invalid-${segment.field}-range`);
          break;
        }
        if (segment.format && !tokensRangeMatchFormat(tokens, start, end, segment.format)) {
          result.matches = false;
          result.issues.push(`invalid-${segment.field}-format`);
          break;
        }
        for (let index = start; index <= end; index += 1) claimed.add(index);
        const value = joinTokens(tokens, start, end, delimiter);
        if (segment.field === "slug") result.slug = value;
        else if (segment.field === "creator") result.creator = value;
        else if (segment.field === "sourceId") result.sourceId = value;
        else if (segment.field === "source") result.source = value;
        if (segment.literal && value.toLowerCase() !== String(segment.literal).toLowerCase()) {
          result.matches = false;
          result.issues.push(`unexpected-${segment.field}-literal`);
          break;
        }
        continue;
      }

      const index = resolveTokenIndex(segment.position, tokens.length);
      if (index < 0 || index >= tokens.length || claimed.has(index)) {
        result.matches = false;
        result.issues.push(`invalid-${segment.field}-position`);
        break;
      }
      claimed.add(index);
      const token = tokens[index];
      if (segment.literal && token.toLowerCase() !== String(segment.literal).toLowerCase()) {
        result.matches = false;
        result.issues.push(`unexpected-${segment.field}-literal`);
        break;
      }
      if (segment.format && !tokenMatchesFormat(token, segment.format)) {
        result.matches = false;
        result.issues.push(`invalid-${segment.field}-format`);
        break;
      }
      if (segment.field === "sourceId") result.sourceId = token;
      else if (segment.field === "creator") result.creator = token;
      else if (segment.field === "source") result.source = token;
      else if (segment.field === "slug") result.slug = token;
    }

    if (!result.matches || !result.sourceId) {
      return emptyParse(result.issues.length ? result.issues : ["missing-source-id"]);
    }
    if (!result.slug) {
      const middle = tokens.filter((_, index) => !claimed.has(index));
      if (middle.length) result.slug = middle.join(delimiter);
    }
    return result;
  }

  function parseFilenameRegex(name, profile) {
    const normalized = normalizeName(name);
    const match = normalized.match(buildAssetIdRegex(profile));
    if (!match) return emptyParse(["regex-no-match"]);
    const sourceId = match[2] || match[1] || null;
    const slug = match[2] && match[1] ? normalizeName(match[1]) : null;
    if (!sourceId) return emptyParse(["regex-missing-source-id"]);
    return {
      sourceId: String(sourceId),
      creator: null,
      source: profile.id || null,
      slug,
      matches: true,
      issues: []
    };
  }

  function parseFilenameStrippedPrefix(name, profile) {
    const parseConfig = profile.filenameParse;
    if (!parseConfig || !Array.isArray(parseConfig.segments) || !parseConfig.segments.length) {
      return emptyParse(["missing-filename-layout"]);
    }

    const delimiter = parseConfig.delimiter || "_";
    const tokens = splitFilenameTokens(name, delimiter);
    if (tokens.length < 2) return emptyParse(["too-few-filename-segments"]);

    const sourceIdSegment = parseConfig.segments.find((segment) => segment.field === "sourceId");
    if (!sourceIdSegment) return emptyParse(["missing-source-id-segment"]);

    const sourceLiteralSegment = parseConfig.segments.find(
      (segment) => segment.field === "source" && segment.literal && Number(segment.position) === 0
    );
    if (!sourceLiteralSegment) {
      return emptyParse(["not-stripped-prefix-layout"]);
    }

    const literal = String(sourceLiteralSegment.literal).toLowerCase();
    if (tokens[0] && tokens[0].toLowerCase() === literal) {
      return emptyParse(["source-prefix-still-present"]);
    }

    const sourceIdIndex = resolveTokenIndex(sourceIdSegment.position, tokens.length);
    if (sourceIdIndex < 1 || sourceIdIndex >= tokens.length) {
      return emptyParse(["invalid-source-id-position"]);
    }

    const sourceIdToken = tokens[sourceIdIndex];
    if (sourceIdSegment.format && !tokenMatchesFormat(sourceIdToken, sourceIdSegment.format)) {
      return emptyParse(["invalid-source-id-format"]);
    }
    if (sourceIdSegment.format === "numeric" && !/^\d{5,}$/.test(sourceIdToken)) {
      return emptyParse(["invalid-source-id-format"]);
    }

    const slugTokens = tokens.slice(0, sourceIdIndex);
    if (!slugTokens.length) return emptyParse(["missing-slug"]);

    return {
      sourceId: sourceIdToken,
      creator: null,
      source: profile.id || null,
      slug: slugTokens.join(delimiter),
      matches: true,
      issues: [],
      strippedPrefix: true
    };
  }

  function parseFilename(name, source) {
    const profile = normalizeSource(source);
    if (profile.filenameParse) {
      const structured = parseFilenameStructured(name, profile);
      if (structured.matches) return structured;
      const stripped = parseFilenameStrippedPrefix(name, profile);
      if (stripped.matches) return stripped;
    }
    if (profile.match && profile.match.pattern) {
      return parseFilenameRegex(name, profile);
    }
    if (profile.filenameParse) {
      return parseFilenameStructured(name, profile);
    }
    return parseFilenameRegex(name, profile);
  }

  function buildSourceUrl(source, mode, parsed) {
    if (!parsed || !parsed.matches || !parsed.sourceId) return "";
    const templates = source.urlTemplates || {};
    const cleanupMode = mode === "photo" ? "photo" : "vector";
    const template = templates[cleanupMode] || templates.default || templates.vector || templates.photo || "";
    if (!template) return "";
    return template
      .replace(/\{sourceId\}/g, parsed.sourceId)
      .replace(/\{creator\}/g, parsed.creator || "")
      .replace(/\{source\}/g, parsed.source || source.id || "");
  }

  function buildNotesText(source, mode, parsed) {
    const template = source.notesTemplate || "sourceID: {sourceId}\ncreator: {creator}\nsourceURL: {sourceUrl}";
    const sourceUrl = buildSourceUrl(source, mode, parsed);
    return template
      .replace(/\{sourceId\}/g, parsed.sourceId || "")
      .replace(/\{creator\}/g, parsed.creator || "")
      .replace(/\{sourceUrl\}/g, sourceUrl || "")
      .replace(/\{source\}/g, parsed.source || source.id || "")
      .split("\n")
      .filter((line) => {
        const match = line.match(/^([^:]+):\s*(.*)$/);
        if (!match) return Boolean(line.trim());
        return Boolean(match[2].trim());
      })
      .join("\n");
  }

  function mergeAnnotation(existing, notesText) {
    const mergeLines = String(notesText || "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const mergeByKey = new Map();
    for (const line of mergeLines) {
      const match = line.match(/^([^:]+):\s*(.*)$/);
      if (match) mergeByKey.set(match[1].trim().toLowerCase(), line);
    }

    const existingLines = String(existing || "").split("\n");
    const result = [];
    const handled = new Set();

    for (const line of existingLines) {
      const match = line.match(/^([^:]+):\s*(.*)$/);
      if (match) {
        const key = match[1].trim().toLowerCase();
        if (MANAGED_NOTE_KEYS.has(key) && mergeByKey.has(key)) {
          result.push(mergeByKey.get(key));
          handled.add(key);
          continue;
        }
      }
      result.push(line);
    }

    for (const [key, line] of mergeByKey.entries()) {
      if (!handled.has(key)) result.push(line);
    }

    return result.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  function buildAssetIdRegex(source) {
    const profile = normalizeSource(source);
    if (profile.match && profile.match.pattern) {
      return new RegExp(profile.match.pattern, profile.match.flags || "i");
    }
    const prefix = String(profile.namePrefix || "").replace(/[_\s-]+$/g, "");
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|_)${escaped}_([a-z0-9_]+?)_(\\d{5,})(?:_|$)`, "i");
  }

  function extractAssetId(name, source) {
    const profile = normalizeSource(source);
    const parsed = parseFilename(name, profile);
    if (!parsed.matches || !parsed.sourceId) return null;
    const slugPart = parsed.slug || parsed.creator || "";
    const normalizedSlug = slugPart ? normalizeName(slugPart).replace(/^_|_$/g, "") : "";
    if (normalizedSlug) return `${profile.id}:${parsed.sourceId}:${normalizedSlug}`;
    return `${profile.id}:${parsed.sourceId}`;
  }

  function extractVecteezyAssetId(name) {
    return extractAssetId(name, DEFAULT_VECTEEZY_SOURCE);
  }

  function isLicenseName(name) {
    const normalized = normalizeName(name);
    return normalized
      .split("_")
      .some((token) => token === "license" || token === "licence");
  }

  function hasMeaningfulAnnotation(item) {
    return String(item.annotation || "").trim().length > 0;
  }

  function hasComments(item) {
    return Array.isArray(item.comments) && item.comments.length > 0;
  }

  function hasProtectedTag(item) {
    const tags = Array.isArray(item.tags) ? item.tags : [];
    return tags.some((tag) => PROTECTED_TAGS.has(String(tag).toLowerCase()));
  }

  function protectionReasons(item) {
    const reasons = [];
    if (Number(item.star || 0) > 0) reasons.push("starred");
    if (hasMeaningfulAnnotation(item)) reasons.push("annotated");
    if (hasComments(item)) reasons.push("commented");
    if (hasProtectedTag(item)) reasons.push("protected-tag");
    if (item.isDeleted) reasons.push("already-deleted");
    return reasons;
  }

  function tagsEqual(tagA, tagB) {
    return String(tagA || "").toLowerCase() === String(tagB || "").toLowerCase();
  }

  function isFolderScopedSource(source) {
    const profile = normalizeSource(source);
    if (settingsStore && typeof settingsStore.isFolderScopedSource === "function") {
      return settingsStore.isFolderScopedSource(profile);
    }
    return profile.scopeMode === "folder";
  }

  function hasSourceTag(item, source) {
    const profile = normalizeSource(source);
    const tag = String(profile.sourceTag || "").trim();
    if (!tag) return false;
    const tags = Array.isArray(item.tags) ? item.tags : [];
    return tags.some((value) => tagsEqual(value, tag));
  }

  function hasAcknowledgementTag(item, acknowledgementTag) {
    const tag = String(acknowledgementTag || "").trim();
    if (!tag) return false;
    const tags = Array.isArray(item.tags) ? item.tags : [];
    return tags.some((value) => tagsEqual(value, tag));
  }

  function itemHasSourceUrl(item, expectedUrl) {
    const url = String(item.url || "").trim();
    if (!url) return false;
    if (!expectedUrl) return true;
    return url === expectedUrl;
  }

  function annotationMissingManagedMetadata(annotation, sourceId, sourceUrl) {
    const lines = String(annotation || "").split("\n");
    let hasSourceId = false;
    let hasSourceUrl = false;
    for (const line of lines) {
      const match = line.match(/^([^:]+):\s*(.*)$/i);
      if (!match) continue;
      const key = match[1].trim().toLowerCase();
      const value = match[2].trim();
      if (key === "sourceid" && value) hasSourceId = true;
      if (key === "sourceurl" && value) hasSourceUrl = true;
    }
    if (sourceId && !hasSourceId) return true;
    if (sourceUrl && !hasSourceUrl) return true;
    return false;
  }

  function needsSourceMetadataRecovery(item, sourceId, sourceUrl, notesText) {
    const missingUrl = Boolean(sourceUrl && !itemHasSourceUrl(item, sourceUrl));
    const missingNotes = Boolean(notesText && annotationMissingManagedMetadata(item.annotation, sourceId, sourceUrl));
    return missingUrl || missingNotes;
  }

  function canApplyStrippedPrefixRecovery(item, source) {
    return hasSourceTag(item, source);
  }

  function hasSourceVecteezyTag(item) {
    return hasSourceTag(item, DEFAULT_VECTEEZY_SOURCE);
  }

  function prefixToken(source) {
    return String(normalizeSource(source).namePrefix || "")
      .replace(/[_\s-]+$/g, "")
      .toLowerCase();
  }

  function matchesSource(item, source, folder) {
    const profile = normalizeSource(source);
    if (isFolderScopedSource(profile)) return true;
    const folderName = folder && folder.name ? folder.name : "";
    const token = prefixToken(profile);
    const sourceName = String(profile.name || "").toLowerCase();
    return Boolean(extractAssetId(item.name, profile)) ||
      Boolean(extractAssetId(item.filePath, profile)) ||
      hasSourceTag(item, profile) ||
      (token && String(item.name || "").toLowerCase().includes(token)) ||
      (sourceName && folderName.toLowerCase().includes(sourceName));
  }

  function looksSourceScoped(item, folder, source) {
    return matchesSource(item, source, folder);
  }

  function looksVecteezyScoped(item, folder) {
    return looksSourceScoped(item, folder, DEFAULT_VECTEEZY_SOURCE);
  }

  function extensionSuffix(name) {
    const match = String(name || "").match(/(\.[a-z0-9]+)$/i);
    return match ? match[1] : "";
  }

  function looksLikeUnsplashFilename(name, source) {
    const profile = normalizeSource(source);
    if (profile.id !== "unsplash") return false;
    return /-unsplash$/i.test(stripExtension(name));
  }

  function buildCleanName(name, source) {
    const profile = normalizeSource(source);
    const parsed = parseFilename(name, profile);
    const ext = extensionSuffix(name);
    if (parsed.matches) {
      const base = parsed.slug || parsed.creator || null;
      if (base) return `${base}${ext}`;
    }
    return stripSourcePrefix(name, profile);
  }

  function stripSourcePrefix(name, source) {
    const profile = normalizeSource(source);
    const prefix = String(profile.namePrefix || "");
    if (!prefix) return String(name || "");
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return String(name || "").replace(new RegExp(`^${escaped}[_\\s-]*`, "i"), "").trim();
  }

  function strippedVecteezyName(name) {
    return stripSourcePrefix(name, DEFAULT_VECTEEZY_SOURCE);
  }

  function isVector(item) {
    return VECTOR_EXTS.has(extOf(item));
  }

  function isPreview(item) {
    return PREVIEW_EXTS.has(extOf(item));
  }

  function isPhoto(item) {
    return PREVIEW_EXTS.has(extOf(item));
  }

  function isLicenseDocument(item) {
    return LICENSE_EXTS.has(extOf(item));
  }

  function vectorBaseKey(name) {
    return normalizeName(name);
  }

  function findRedundantAiVectors(group, itemById) {
    const vectors = group.vectorIds
      .map((id) => itemById.get(id))
      .filter(Boolean);
    const epsKeys = new Set();
    const aiByKey = new Map();

    for (const vector of vectors) {
      const key = vectorBaseKey(vector.name);
      if (!key) continue;
      if (extOf(vector) === "eps") {
        epsKeys.add(key);
      } else if (extOf(vector) === "ai") {
        if (!aiByKey.has(key)) aiByKey.set(key, []);
        aiByKey.get(key).push(vector);
      }
    }

    const redundant = [];
    for (const [key, aiItems] of aiByKey) {
      if (epsKeys.has(key)) redundant.push(...aiItems);
    }
    return redundant;
  }

  function trashRedundantAiVectors(groups, itemById, candidateIds, trashCandidates, keptItems) {
    for (const group of groups.values()) {
      for (const vector of findRedundantAiVectors(group, itemById)) {
        if (candidateIds.has(vector.id)) continue;
        const protectedReasons = protectionReasons(vector);
        if (protectedReasons.length > 0) {
          keptItems.push({
            id: vector.id,
            name: vector.name,
            ext: vector.ext,
            reason: "protected-redundant-ai",
            details: protectedReasons
          });
          continue;
        }

        candidateIds.add(vector.id);
        trashCandidates.push({
          id: vector.id,
          name: vector.name,
          ext: vector.ext,
          reason: "redundant-ai-with-eps",
          matchingVectorIds: group.vectorIds.filter((id) => id !== vector.id)
        });
      }
    }
  }

  function resolveMode(options) {
    const mode = options && options.mode ? String(options.mode).toLowerCase() : "vector";
    return CLEANUP_MODES[mode] ? mode : "vector";
  }

  function shouldMoveItem(item, mode) {
    return mode === "photo" ? isPhoto(item) : isVector(item);
  }

  function assetKeyForItem(item, folder, source) {
    const profile = normalizeSource(source);
    if (isFolderScopedSource(profile)) {
      if (!isVector(item) && !isPreview(item)) return null;
      const normalized = normalizeName(item.name);
      return normalized ? `name:${normalized}` : null;
    }
    const explicitId = extractAssetId(item.name, profile) || extractAssetId(item.filePath, profile);
    if (explicitId) return explicitId;
    if (!looksSourceScoped(item, folder, profile)) return null;
    if (!isVector(item) && !isPreview(item)) return null;
    const normalized = normalizeName(item.name);
    return normalized ? `name:${normalized}` : null;
  }

  function snapshotItem(item) {
    return {
      id: item.id,
      name: item.name,
      ext: extOf(item),
      tags: Array.isArray(item.tags) ? item.tags.slice() : [],
      folders: Array.isArray(item.folders) ? item.folders.slice() : [],
      star: Number(item.star || 0),
      annotation: item.annotation || "",
      url: item.url || "",
      commentsCount: Array.isArray(item.comments) ? item.comments.length : 0,
      filePath: item.filePath || "",
      thumbnailPath: item.thumbnailPath || "",
      isDeleted: !!item.isDeleted
    };
  }

  function folderKey(item, selectedFolderId, selectedFolderIds) {
    const folders = Array.isArray(item.folders) ? item.folders : [];
    if (Array.isArray(selectedFolderIds) && selectedFolderIds.length > 0) {
      const selected = new Set(selectedFolderIds);
      const matchingFolders = folders.filter((folderId) => selected.has(folderId)).sort();
      if (matchingFolders.length > 0) return matchingFolders.join("|");
    }
    if (selectedFolderId) return selectedFolderId;
    return folders.slice().sort().join("|") || "unfiled";
  }

  function sourceScopedNameMatch(name, source) {
    const token = prefixToken(source);
    return token ? String(name || "").toLowerCase().includes(token) : false;
  }

  function buildReport(items, folder, options) {
    const selectedFolderId = options && options.selectedFolderId;
    const selectedFolderIds = options && Array.isArray(options.selectedFolderIds) && options.selectedFolderIds.length > 0
      ? options.selectedFolderIds.slice()
      : selectedFolderId ? [selectedFolderId] : [];
    const mode = resolveMode(options);
    const destinations = resolveDestinations(options);
    const modePolicy = resolveModePolicy(mode, destinations);
    const scanningDestination = isScanningDestinationFolder(selectedFolderId, modePolicy.destinationFolderId);
    const source = resolveSource(options);
    const acknowledgementTag = resolveAcknowledgementTag(options);
    const itemSnapshots = items.map(snapshotItem);
    const groups = new Map();
    const trashCandidates = [];
    const previewCandidates = [];
    const tagCandidates = [];
    const acknowledgementTagCandidates = [];
    const renameCandidates = [];
    const notesCandidates = [];
    const moveCandidates = [];
    const keptItems = [];
    const ambiguousItems = [];

    if (modePolicy.trashPreviews) {
      for (const item of itemSnapshots) {
        const assetId = assetKeyForItem(item, folder, source);
        const key = assetId ? `${folderKey(item, selectedFolderId, selectedFolderIds)}::${assetId}` : null;
        if (key) {
          if (!groups.has(key)) {
            groups.set(key, {
              key,
              assetId,
              folderId: folderKey(item, selectedFolderId, selectedFolderIds),
              vectorIds: [],
              previewIds: [],
              itemIds: []
            });
          }
          const group = groups.get(key);
          group.itemIds.push(item.id);
          if (isVector(item)) group.vectorIds.push(item.id);
          if (isPreview(item)) group.previewIds.push(item.id);
        }
      }
    }

    const itemById = new Map(itemSnapshots.map((item) => [item.id, item]));
    const candidateIds = new Set();

    if (modePolicy.trashPreviews) {
      for (const group of groups.values()) {
        if (group.vectorIds.length === 0) continue;

        for (const previewId of group.previewIds) {
          const item = itemById.get(previewId);
          const protectedReasons = protectionReasons(item);
          if (protectedReasons.length > 0) {
            keptItems.push({
              id: item.id,
              name: item.name,
              ext: item.ext,
              reason: "protected-preview",
              details: protectedReasons
            });
            continue;
          }

          previewCandidates.push({
            id: item.id,
            name: item.name,
            ext: item.ext,
            reason: "matching-vector-preview",
            matchingVectorIds: group.vectorIds.slice()
          });
          candidateIds.add(item.id);
          trashCandidates.push({
            id: item.id,
            name: item.name,
            ext: item.ext,
            reason: "matching-vector-preview",
            matchingVectorIds: group.vectorIds.slice()
          });
        }
      }

      if (mode === "vector") {
        trashRedundantAiVectors(groups, itemById, candidateIds, trashCandidates, keptItems);
      }
    }

    const hasSourceAssets = itemSnapshots.some((item) => {
      if (isFolderScopedSource(source)) return !isLicenseDocument(item);
      return parseFilename(item.name, source).matches;
    });
    for (const item of itemSnapshots) {
      if (!isLicenseDocument(item)) continue;

      const protectedReasons = protectionReasons(item);
      if (protectedReasons.length > 0) {
        keptItems.push({
          id: item.id,
          name: item.name,
          ext: item.ext,
          reason: "protected-license-file",
          details: protectedReasons
        });
        continue;
      }

      if (hasSourceAssets && isLicenseName(item.name)) {
        candidateIds.add(item.id);
        trashCandidates.push({
          id: item.id,
          name: item.name,
          ext: item.ext,
          reason: "redundant-source-license-file"
        });
      } else {
        ambiguousItems.push({
          id: item.id,
          name: item.name,
          ext: item.ext,
          reason: "license-file-not-clearly-license"
        });
      }
    }

    if (mode === "vector") {
      for (const item of itemSnapshots) {
        if (candidateIds.has(item.id)) continue;
        if (isLicenseDocument(item) || isVector(item) || isPreview(item)) continue;
        if (sourceScopedNameMatch(item.name, source)) {
          ambiguousItems.push({
            id: item.id,
            name: item.name,
            ext: item.ext,
            reason: "source-item-unsupported-type"
          });
        }
      }
    } else {
      for (const item of itemSnapshots) {
        if (candidateIds.has(item.id)) continue;
        if (!isVector(item)) continue;
        if (!looksSourceScoped(item, folder, source)) continue;
        ambiguousItems.push({
          id: item.id,
          name: item.name,
          ext: item.ext,
          reason: "source-item-unsupported-type"
        });
      }
    }

    for (const item of itemSnapshots) {
      if (candidateIds.has(item.id)) continue;
      if (item.isDeleted) continue;
      if (hasSourceTag(item, source)) continue;
      if (!looksSourceScoped(item, folder, source)) continue;

      tagCandidates.push({
        id: item.id,
        name: item.name,
        ext: item.ext,
        tag: source.sourceTag,
        reason: "missing-source-tag"
      });
    }

    if (source.addAcknowledgementTag && acknowledgementTag) {
      for (const item of itemSnapshots) {
        if (candidateIds.has(item.id)) continue;
        if (item.isDeleted) continue;
        if (!looksSourceScoped(item, folder, source)) continue;
        if (hasAcknowledgementTag(item, acknowledgementTag)) continue;

        acknowledgementTagCandidates.push({
          id: item.id,
          name: item.name,
          ext: item.ext,
          tag: acknowledgementTag,
          reason: "missing-acknowledgement-tag"
        });
      }
    }

    for (const item of itemSnapshots) {
      if (candidateIds.has(item.id)) continue;
      if (item.isDeleted) continue;
      if (isFolderScopedSource(source)) continue;
      const parsed = parseFilename(item.name, source);
      if (parsed.strippedPrefix && !canApplyStrippedPrefixRecovery(item, source)) continue;
      const newName = buildCleanName(item.name, source);
      if (!newName || newName === item.name) continue;

      renameCandidates.push({
        id: item.id,
        name: item.name,
        newName,
        ext: item.ext,
        reason: parsed.strippedPrefix ? "recover-stripped-source-id-from-name" : (parsed.matches ? "strip-source-metadata-from-name" : "remove-source-prefix")
      });
    }

    for (const item of itemSnapshots) {
      if (candidateIds.has(item.id)) continue;
      if (item.isDeleted) continue;
      if (looksLikeUnsplashFilename(item.name, source)) {
        const parsed = parseFilename(item.name, source);
        if (!parsed.matches) {
          ambiguousItems.push({
            id: item.id,
            name: item.name,
            ext: item.ext,
            reason: "unsplash-filename-parse-failed",
            details: parsed.issues.length ? parsed.issues : ["parse-failed"]
          });
        }
      }
    }

    for (const item of itemSnapshots) {
      if (candidateIds.has(item.id)) continue;
      if (item.isDeleted) continue;
      if (isFolderScopedSource(source)) continue;
      if (hasSourceTag(item, source)) continue;

      const stripped = parseFilenameStrippedPrefix(item.name, source);
      if (!stripped.matches) continue;

      candidateIds.add(item.id);
      ambiguousItems.push({
        id: item.id,
        name: item.name,
        ext: item.ext,
        reason: "stripped-filename-without-source-tag",
        details: [
          `Detected source ID ${stripped.sourceId} without ${source.sourceTag}.`,
          "Add the source tag manually or confirm the item belongs to this source."
        ]
      });
    }

    for (const item of itemSnapshots) {
      if (candidateIds.has(item.id)) continue;
      if (item.isDeleted) continue;
      if (isFolderScopedSource(source)) continue;

      const parsed = parseFilename(item.name, source);
      if (!parsed.matches || !parsed.sourceId) continue;

      if (parsed.strippedPrefix) {
        if (!canApplyStrippedPrefixRecovery(item, source)) continue;
      } else if (!looksSourceScoped(item, folder, source)) {
        continue;
      }

      const sourceUrl = buildSourceUrl(source, mode, parsed);
      const notesText = buildNotesText(source, mode, parsed);
      if (!notesText && !sourceUrl) continue;
      if (!needsSourceMetadataRecovery(item, parsed.sourceId, sourceUrl, notesText)) continue;

      notesCandidates.push({
        id: item.id,
        name: item.name,
        ext: item.ext,
        sourceId: parsed.sourceId,
        creator: parsed.creator || null,
        sourceUrl,
        annotationPreview: mergeAnnotation(item.annotation, notesText),
        notesText,
        reason: parsed.strippedPrefix ? "recover-source-metadata" : "populate-source-metadata"
      });
    }

    if (!scanningDestination) {
      for (const item of itemSnapshots) {
        if (candidateIds.has(item.id)) continue;
        if (item.isDeleted) continue;
        if (!shouldMoveItem(item, mode)) continue;
        if (!looksSourceScoped(item, folder, source)) continue;

        const folders = Array.isArray(item.folders) ? item.folders : [];
        const alreadyInDestination = folders.includes(modePolicy.destinationFolderId);
        const selectedFolderIdSet = new Set(selectedFolderIds);
        const stillInSource = folders.some((folderId) => selectedFolderIdSet.has(folderId));
        if (alreadyInDestination && !stillInSource) continue;

        moveCandidates.push({
          id: item.id,
          name: item.name,
          ext: item.ext,
          fromFolderId: selectedFolderId || null,
          fromFolderIds: selectedFolderIds.slice(),
          toFolderId: modePolicy.destinationFolderId,
          toFolderName: modePolicy.destinationFolderName,
          reason: modePolicy.moveReason
        });
      }
    }

    const movePolicy = {
      mode: "optional-post-run",
      destinationFolderId: modePolicy.destinationFolderId,
      destinationFolderName: modePolicy.destinationFolderName,
      appliesTo: modePolicy.moveAppliesTo
    };
    if (scanningDestination) {
      movePolicy.disabled = true;
      movePolicy.disabledReason = buildMoveDisabledReason(modePolicy.destinationFolderName);
    }

    const bundleSummaries = Array.from(groups.values()).map((group) => ({
      key: group.key,
      assetId: group.assetId,
      vectorCount: group.vectorIds.length,
      previewCount: group.previewIds.length,
      itemCount: group.itemIds.length,
      vectorIds: group.vectorIds,
      previewIds: group.previewIds
    }));

    return {
      reportVersion: REPORT_VERSION,
      mode,
      source: {
        id: source.id,
        name: source.name,
        sourceTag: source.sourceTag,
        addAcknowledgementTag: Boolean(source.addAcknowledgementTag)
      },
      generatedAt: new Date().toISOString(),
      folder: {
        id: folder && folder.id ? folder.id : selectedFolderId || null,
        name: folder && folder.name ? folder.name : "",
        scannedFolderIds: selectedFolderIds.slice(),
        scannedFolderCount: selectedFolderIds.length
      },
      policy: {
        previewRemovalEnabled: modePolicy.trashPreviews,
        previewRemovalReason: modePolicy.trashPreviews ? "exact-match-vector-preview" : null,
        trashMode: "eagle-trash-only"
      },
      tagPolicy: {
        tag: source.sourceTag,
        mode: "append-only",
        appliesTo: "non-trash source-scoped items missing source tag"
      },
      acknowledgementTagPolicy: source.addAcknowledgementTag && acknowledgementTag
        ? {
          tag: acknowledgementTag,
          mode: "append-only",
          appliesTo: "non-trash source-scoped items missing acknowledgement tag"
        }
        : null,
      renamePolicy: {
        mode: "strip-source-metadata-from-name",
        appliesTo: "non-trash items with parseable filenames, or items whose Eagle name starts with the source prefix"
      },
      movePolicy,
      notesPolicy: {
        mode: "merge-managed-keys",
        appliesTo: "non-trash source-scoped items with parseable source IDs"
      },
      counts: {
        scannedItems: itemSnapshots.length,
        bundleGroups: bundleSummaries.length,
        trashCandidates: trashCandidates.length,
        previewCandidates: previewCandidates.length,
        tagCandidates: tagCandidates.length,
        acknowledgementTagCandidates: acknowledgementTagCandidates.length,
        renameCandidates: renameCandidates.length,
        notesCandidates: notesCandidates.length,
        moveCandidates: moveCandidates.length,
        keptItems: keptItems.length,
        ambiguousItems: ambiguousItems.length
      },
      trashCandidates,
      previewCandidates,
      tagCandidates,
      acknowledgementTagCandidates,
      renameCandidates,
      notesCandidates,
      moveCandidates,
      keptItems,
      ambiguousItems,
      bundleSummaries,
      itemSnapshot: itemSnapshots,
      apply: {
        status: "not-applied",
        appliedAt: null,
        results: []
      }
    };
  }

  const api = {
    REPORT_VERSION,
    VECTOR_EXTS,
    PREVIEW_EXTS,
    LICENSE_EXTS,
    VECTEEZY_SOURCE_TAG,
    DEFAULT_VECTEEZY_SOURCE,
    DEFAULT_DESTINATIONS,
    STOCK_VECTORS_FOLDER_ID,
    STOCK_VECTORS_FOLDER_NAME,
    STOCK_PHOTOS_FOLDER_ID,
    STOCK_PHOTOS_FOLDER_NAME,
    CLEANUP_MODES,
    resolveDestinations,
    resolveModePolicy,
    buildMoveDisabledReason,
    isScanningDestinationFolder,
    normalizeName,
    normalizeSource,
    stripSourcePrefix,
    buildCleanName,
    looksLikeUnsplashFilename,
    strippedVecteezyName,
    parseFilename,
    buildSourceUrl,
    buildNotesText,
    mergeAnnotation,
    extractAssetId,
    extractVecteezyAssetId,
    isLicenseName,
    isLicenseDocument,
    isPhoto,
    matchesSource,
    looksSourceScoped,
    protectionReasons,
    isFolderScopedSource,
    tagsEqual,
    hasSourceTag,
    hasAcknowledgementTag,
    hasSourceVecteezyTag,
    buildReport
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.StockAssetCleanupCore = api;
  root.VecteezyCleanupCore = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
