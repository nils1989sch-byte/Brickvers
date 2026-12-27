extends Control
## Tiny helper: a Control whose drawing is done by a callback (draw_fn(self)).

var draw_fn: Callable


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func _draw() -> void:
	if draw_fn.is_valid():
		draw_fn.call(self)
