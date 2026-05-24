#!/bin/bash
# Usage: ./icon-to-icns.sh AppIcon.icon
# Converts an Apple Icon Composer .icon package to a .icns file

ICON_PACKAGE="$1"

if [ -z "$ICON_PACKAGE" ] || [ ! -d "$ICON_PACKAGE" ]; then
    echo "Usage: ./icon-to-icns.sh path/to/AppIcon.icon"
    exit 1
fi

# Find the largest image in the Assets folder
SOURCE_IMAGE=$(ls -S "$ICON_PACKAGE/Assets/"*.{png,jpg,jpeg} 2>/dev/null | head -1)

if [ -z "$SOURCE_IMAGE" ]; then
    echo "❌ No images found in $ICON_PACKAGE/Assets/"
    exit 1
fi

echo "📸 Using source image: $SOURCE_IMAGE"

# Convert to PNG if needed
PNG_IMAGE=/tmp/icon_source_$$.png
sips -s format png "$SOURCE_IMAGE" --out "$PNG_IMAGE" > /dev/null

# Create iconset with all required macOS sizes
ICONSET=/tmp/AppIcon_$$.iconset
mkdir -p "$ICONSET"

sips -z 16 16     "$PNG_IMAGE" --out "$ICONSET/icon_16x16.png"      > /dev/null
sips -z 32 32     "$PNG_IMAGE" --out "$ICONSET/icon_16x16@2x.png"   > /dev/null
sips -z 32 32     "$PNG_IMAGE" --out "$ICONSET/icon_32x32.png"      > /dev/null
sips -z 64 64     "$PNG_IMAGE" --out "$ICONSET/icon_32x32@2x.png"   > /dev/null
sips -z 128 128   "$PNG_IMAGE" --out "$ICONSET/icon_128x128.png"    > /dev/null
sips -z 256 256   "$PNG_IMAGE" --out "$ICONSET/icon_128x128@2x.png" > /dev/null
sips -z 256 256   "$PNG_IMAGE" --out "$ICONSET/icon_256x256.png"    > /dev/null
sips -z 512 512   "$PNG_IMAGE" --out "$ICONSET/icon_256x256@2x.png" > /dev/null
sips -z 512 512   "$PNG_IMAGE" --out "$ICONSET/icon_512x512.png"    > /dev/null
sips -z 1024 1024 "$PNG_IMAGE" --out "$ICONSET/icon_512x512@2x.png" > /dev/null

# Convert to .icns
OUTPUT="${ICON_PACKAGE%.icon}.icns"
iconutil -c icns "$ICONSET" -o "$OUTPUT"

# Cleanup
rm -rf "$ICONSET" "$PNG_IMAGE"

echo "✅ Created: $OUTPUT"
echo ""
echo "To apply to SubstackLinker.app:"
echo "  1. Open the .icns in Preview"
echo "  2. Cmd+A, Cmd+C"
echo "  3. Right-click SubstackLinker.app → Get Info"
echo "  4. Click the icon thumbnail → Cmd+V"
