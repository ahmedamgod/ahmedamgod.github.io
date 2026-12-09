extends Node
# Sound effects + the recorded pronunciation of every word.

var _players = []
var _voice : AudioStreamPlayer
var _cache = {}
var _loops = {}
const SFX_DB = -5.0      # effects a bit lower so the word voice is always clear

func _ready():
	pause_mode = Node.PAUSE_MODE_PROCESS
	for i in 6:
		var p = AudioStreamPlayer.new()
		add_child(p)
		_players.append(p)
	_voice = AudioStreamPlayer.new()
	_voice.volume_db = 2
	add_child(_voice)

func _stream(name):
	if not _cache.has(name):
		var path = "res://data/sfx/" + name + ".ogg"
		var st = load(path) if ResourceLoader.exists(path) else null
		if st != null:
			st.loop = false   # one-shot; loop() makes its own looping copy
		_cache[name] = st
	return _cache[name]

func play(name, volume_db = 0.0, pitch = 1.0):
	var s = _stream(name)
	if s == null:
		return
	var player = _players[0]
	for p in _players:
		if not p.playing:
			player = p
			break
	player.stream = s
	player.volume_db = volume_db + SFX_DB
	player.pitch_scale = pitch
	player.play()

# Positional sound in the 3D world (gunshots of bots etc.).
func play_at(name, parent, pos, unit_db = 6.0):
	var s = _stream(name)
	if s == null or parent == null:
		return
	var p = AudioStreamPlayer3D.new()
	p.stream = s
	p.unit_db = unit_db + SFX_DB
	p.unit_size = 12
	p.max_distance = 140
	p.attenuation_model = AudioStreamPlayer3D.ATTENUATION_INVERSE_DISTANCE
	parent.add_child(p)
	p.global_transform.origin = pos
	p.play()
	p.connect("finished", p, "queue_free")

func say(w):
	if w == null:
		return
	var s = Words.audio(w)
	if s != null:
		s.loop = false
		_voice.stream = s
		_voice.play()

func say_file(name):
	var s = _stream(name)
	if s != null:
		_voice.stream = s
		_voice.play()

func loop(name, on, volume_db = -6.0):
	if on:
		if _loops.has(name):
			return
		var s = _stream(name)
		if s == null:
			return
		s = s.duplicate()
		s.loop = true
		var p = AudioStreamPlayer.new()
		p.stream = s
		p.volume_db = volume_db
		add_child(p)
		p.play()
		_loops[name] = p
	elif _loops.has(name):
		_loops[name].queue_free()
		_loops.erase(name)

func stop_loops():
	for k in _loops.keys():
		loop(k, false)
