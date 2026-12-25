class_name Qr
## Makes a QR code of a text: of bytes, with the error correction M, of the versions 1 to 6, which hold 106 bytes.
## qr_test.gd compares it with the codes of the web game.

## Of each version: how many bytes of correction each block has, how many blocks there are, and how many bytes of data in each.
const BLOCKS := [[10, 1, 16], [16, 1, 28], [26, 1, 44], [18, 2, 32], [24, 2, 43], [16, 4, 27]]


## The rows of the code, each with a byte for each module: 1 is dark. Empty when the text is too long.
static func encode(text: String, mask := 0) -> Array[PackedByteArray]:
	var bytes := text.to_utf8_buffer()
	for version in range(1, 7):
		var block: Array = BLOCKS[version - 1]
		if bytes.size() + 2 <= block[1] * block[2]:
			return _place(version, _codewords(bytes, block), mask)
	return []


static func _codewords(bytes: PackedByteArray, block: Array) -> PackedByteArray:
	# Four bits that say "bytes", eight of the length, the bytes and four bits of nothing: all is moved by half a byte
	var data := PackedByteArray([0x40 | bytes.size() >> 4])
	var half := bytes.size() & 15
	for each in bytes:
		data.append(half << 4 | each >> 4)
		half = each & 15
	data.append(half << 4)
	var fill := 0xec
	while data.size() < block[1] * block[2]:
		data.append(fill)
		fill ^= 0xec ^ 0x11
	var parts: Array[PackedByteArray] = []
	var checks: Array[PackedByteArray] = []
	for i in block[1]:
		parts.append(data.slice(i * block[2], (i + 1) * block[2]))
		checks.append(_correction(parts[i], block[0]))
	# The blocks take turns
	var all := PackedByteArray()
	for each in [parts, checks]:
		for i in each[0].size():
			for part in each:
				all.append(part[i])
	return all


## A product in the field of 256 elements that the code counts in.
static func _times(a: int, b: int) -> int:
	var product := 0
	while b > 0:
		if b & 1:
			product ^= a
		a <<= 1
		if a & 256:
			a ^= 0x11d
		b >>= 1
	return product


static func _correction(data: PackedByteArray, count: int) -> PackedByteArray:
	var divisor := PackedByteArray([1])
	var root := 1
	for i in count:
		divisor.append(0)
		for j in range(divisor.size() - 1, 0, -1):
			divisor[j] = divisor[j] ^ _times(divisor[j - 1], root)
		root = _times(root, 2)
	var rest := PackedByteArray()
	rest.resize(count)
	for each in data:
		var factor := each ^ rest[0]
		rest.remove_at(0)
		rest.append(0)
		for i in count:
			rest[i] = rest[i] ^ _times(divisor[i + 1], factor)
	return rest


static func _place(version: int, words: PackedByteArray, mask: int) -> Array[PackedByteArray]:
	var size := 17 + 4 * version
	var rows: Array[PackedByteArray] = []
	# What is not data: the finders, the timing, the alignment and the format
	var fixed: Array[PackedByteArray] = []
	for y in size:
		rows.append(PackedByteArray())
		rows[y].resize(size)
		fixed.append(rows[y].duplicate())
	for i in size:
		for each in [Vector2i(i, 6), Vector2i(6, i)]:
			rows[each.y][each.x] = 1 - i % 2
			fixed[each.y][each.x] = 1
	for middle in [Vector2i(3, 3), Vector2i(size - 4, 3), Vector2i(3, size - 4)]:
		for dy in range(-4, 5):
			for dx in range(-4, 5):
				var at := Vector2i(middle.x + dx, middle.y + dy)
				if at.x < 0 or at.y < 0 or at.x >= size or at.y >= size:
					continue
				rows[at.y][at.x] = 0 if maxi(absi(dx), absi(dy)) in [2, 4] else 1
				fixed[at.y][at.x] = 1
	if version > 1:
		for dy in range(-2, 3):
			for dx in range(-2, 3):
				rows[size - 7 + dy][size - 7 + dx] = 0 if maxi(absi(dx), absi(dy)) == 1 else 1
				fixed[size - 7 + dy][size - 7 + dx] = 1
	_place_format(rows, fixed, size, mask)

	# The data goes up and down in pairs of columns from the right, past the column of the timing
	var bit := 0
	var right := size - 1
	var up := true
	while right > 0:
		if right == 6:
			right -= 1
		for step in size:
			var y := size - 1 - step if up else step
			for x in [right, right - 1]:
				if fixed[y][x]:
					continue
				var dark := bit < words.size() * 8 and (words[bit >> 3] >> (7 - bit % 8)) & 1 == 1
				bit += 1
				rows[y][x] = int(dark != _masked(mask, x, y))
		right -= 2
		up = not up
	return rows


static func _masked(mask: int, x: int, y: int) -> bool:
	match mask:
		0: return (x + y) % 2 == 0
		1: return y % 2 == 0
		2: return x % 3 == 0
		3: return (x + y) % 3 == 0
		4: return (x / 3 + y / 2) % 2 == 0
		5: return x * y % 2 + x * y % 3 == 0
		6: return (x * y % 2 + x * y % 3) % 2 == 0
	return ((x + y) % 2 + x * y % 3) % 2 == 0


## The format tells the error correction (M is 0) and the mask, twice.
static func _place_format(rows: Array[PackedByteArray], fixed: Array[PackedByteArray], size: int, mask: int) -> void:
	var rest := mask
	for i in 10:
		rest = rest << 1 ^ (rest >> 9) * 0x537
	var bits := (mask << 10 | rest) ^ 0x5412
	for i in 15:
		var dark := bits >> i & 1
		var first := Vector2i(8, i if i < 6 else i + 1) if i < 8 else Vector2i(7 if i == 8 else 14 - i, 8)
		var second := Vector2i(size - 1 - i, 8) if i < 8 else Vector2i(8, size - 15 + i)
		for at in [first, second]:
			rows[at.y][at.x] = dark
			fixed[at.y][at.x] = 1
	rows[size - 8][8] = 1
	fixed[size - 8][8] = 1
