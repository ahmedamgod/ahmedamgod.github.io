extends Node
# Runs a match where the player cannot die, so the bots must fight until one is left.
# Run: godot --path . res://tests/BotMatch.tscn

func _ready():
	call_deferred("_go")

func _go():
	var d = Node.new()
	d.set_script(load("res://tests/BotMatchDriver.gd"))
	get_tree().root.add_child(d)
	d.call_deferred("run")
