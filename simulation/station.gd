extends Node3D

var TYPES: Array = []
var NAMES: Array = []
var definition: Dictionary = {}
var station_number: int = 1
var prop_groups: Array = []
const Props = preload("res://props.gd")
var context: Dictionary = {}
var actions: Array = []
var selected: int = -1
var remaining: float = 0
var verified: bool = false
var busy: bool = false
var locked_by_parent: bool = false
var configured: bool = false
var poll_elapsed: float = 3
var pending: Dictionary = {}
var completed: Dictionary = {}
var camera: Camera3D
var objects: Array[MeshInstance3D] = []
var time_label: Label
var status_label: Label
var selection_label: Label
var detail_label: Label
var confirm_button: Button
var poll: HTTPRequest
var action_request: HTTPRequest
var bridge

func _ready():
	if OS.has_feature("web"):
		bridge = JavaScriptBridge.get_interface("window")
		station_number = int(bridge.osceStationNumber)
	var path = "res://scenes/station-%02d.json" % station_number
	if FileAccess.file_exists(path):
		definition = JSON.parse_string(FileAccess.get_file_as_string(path))
	TYPES = definition.get("types", [])
	NAMES = definition.get("names", [])
	build_room()
	build_ui()
	poll = HTTPRequest.new()
	poll.timeout = 8
	add_child(poll)
	poll.request_completed.connect(on_poll)
	action_request = HTTPRequest.new()
	action_request.timeout = 10
	add_child(action_request)
	action_request.request_completed.connect(on_action)
	if not OS.has_feature("web"):
		status_label.text = "Pratinjau editor. Buka dari aplikasi web untuk menghubungkan sesi."

func box(at: Vector3, size: Vector3, color: Color) -> MeshInstance3D:
	var node = MeshInstance3D.new()
	var mesh = BoxMesh.new()
	mesh.size = size
	node.mesh = mesh
	var material = StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = 0.7
	node.material_override = material
	node.position = at
	add_child(node)
	return node

func prop(at: Vector3, size: Vector3, color: Color, index: int):
	var node = box(at, size, color)
	objects.append(node)
	var body = StaticBody3D.new()
	body.set_meta("action", index)
	var collision = CollisionShape3D.new()
	var shape = BoxShape3D.new()
	shape.size = size + Vector3(0.18, 0.18, 0.18)
	collision.shape = shape
	body.add_child(collision)
	node.add_child(body)
	var label = Label3D.new()
	label.text = NAMES[index]
	label.font_size = 40
	label.pixel_size = 0.007
	label.position = at + Vector3(0, size.y / 2 + 0.4, 0)
	label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	label.modulate = Color("103b38")
	label.outline_modulate = Color("ffffff")
	label.outline_size = 10
	add_child(label)
	return node

func build_room():
	var environment = WorldEnvironment.new()
	var settings = Environment.new()
	settings.background_mode = Environment.BG_COLOR
	settings.background_color = Color("c3d9d5")
	settings.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	settings.ambient_light_color = Color.WHITE
	settings.ambient_light_energy = 0.55
	environment.environment = settings
	add_child(environment)
	var light = DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-55, -30, 0)
	light.light_energy = 0.9
	light.shadow_enabled = true
	add_child(light)
	camera = Camera3D.new()
	add_child(camera)
	camera.position = Vector3(8, 8, 11)
	camera.look_at(Vector3(0, 0.5, 0))
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 12
	box(Vector3(0, -1.2, 0), Vector3(14, 0.2, 11), Color("dce6e2"))
	box(Vector3(0, 1.5, -4.6), Vector3(14, 5.5, 0.2), Color("f0f5f1"))
	box(Vector3(-6.8, 1.5, 0), Vector3(0.2, 5.5, 9), Color(definition.get("accent", "87b5ad")))
	box(Vector3(0, 3, -4.4), Vector3(5.8, 0.9, 0.12), Color("0d645a"))
	var sign_text = Label3D.new()
	sign_text.text = str(definition.get("title", "SCENE TIDAK TERSEDIA"))
	sign_text.position = Vector3(0, 3, -4.25)
	sign_text.font_size = 54
	sign_text.pixel_size = 0.006
	add_child(sign_text)
	box(Vector3(0, 0.3, 0), Vector3(8, 0.25, 4.3), Color("cda97c"))
	for x in [-3.4, 3.4]:
		for z in [-1.6, 1.6]:
			box(Vector3(x, -0.45, z), Vector3(0.18, 1.4, 0.18), Color("32655e"))
	if station_number != 1:
		build_scenario_props()
		return
	prop(Vector3(-2.5, 0.52, 0.7), Vector3(1.35, 0.08, 1.75), Color("fcf8e8"), 0)
	for i in range(5):
		box(Vector3(-2.5, 0.57, 0.2 + i * 0.18), Vector3(0.9, 0.015, 0.025), Color("5c8b83"))
	prop(Vector3(-0.55, 1.22, -0.8), Vector3(1.9, 1.25, 0.18), Color("173a43"), 1)
	box(Vector3(-0.55, 1.23, -0.69), Vector3(1.65, 0.95, 0.025), Color("40b7b1"))
	box(Vector3(-0.55, 0.65, -0.8), Vector3(0.18, 0.6, 0.16), Color("244e54"))
	box(Vector3(-0.55, 0.48, 0.15), Vector3(1.65, 0.08, 0.65), Color("31545a"))
	prop(Vector3(1.5, 0.65, -0.6), Vector3(1, 0.4, 0.85), Color("254249"), 2)
	box(Vector3(1.5, 0.91, -0.6), Vector3(1.2, 0.15, 0.27), Color("173039"))
	prop(Vector3(2.2, 0.5, 1), Vector3(1.25, 0.1, 1.5), Color("f0bd65"), 3)
	box(Vector3(2.2, 0.57, 1), Vector3(1.05, 0.02, 1.25), Color("fff8e8"))
	for i in range(5):
		box(Vector3(4.8, 0.2 + i * 0.55, -3.3), Vector3(2, 0.12, 1), Color("fff8e8"))
		for j in range(4):
			box(Vector3(4.15 + j * 0.4, 0.45 + i * 0.55, -3.3), Vector3(0.23, 0.35, 0.25), Color("70b6a5") if j % 2 == 0 else Color("e9b668"))

func build_scenario_props():
	objects.resize(TYPES.size())
	for item in definition.get("props", []):
		var p = item.position
		var at = Vector3(p[0], p[1], p[2])
		var model = Props.new().build(self, at, item.kind, Color(item.get("color", "70b6a5")))
		var indices: Array[int] = []
		for action_index in item.actions:
			indices.append(int(action_index))
		for index in indices:
			objects[int(index)] = model
		var body = StaticBody3D.new()
		body.set_meta("actions", indices)
		var collision = CollisionShape3D.new()
		var shape = BoxShape3D.new()
		var s = item.get("hitbox", [1.5, 1.4, 1.5])
		shape.size = Vector3(s[0], s[1], s[2])
		collision.shape = shape
		body.add_child(collision)
		model.add_child(body)
		var label = Label3D.new()
		label.text = item.label
		label.position = at + Vector3(0, float(s[1]) / 2 + 0.25, 0)
		label.font_size = 38
		label.pixel_size = 0.006
		label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		label.modulate = Color("103b38")
		label.outline_modulate = Color.WHITE
		label.outline_size = 10
		add_child(label)
		prop_groups.append({"node": model, "actions": indices})

func build_ui():
	var layer = CanvasLayer.new()
	add_child(layer)
	var top = VBoxContainer.new()
	top.position = Vector2(20, 18)
	top.size = Vector2(580, 120)
	top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(top)
	var title = Label.new()
	title.text = "STATION %02d  /  %s" % [station_number, definition.get("title", "TIDAK TERSEDIA")]
	title.add_theme_font_size_override("font_size", 24)
	title.add_theme_color_override("font_color", Color("103b38"))
	top.add_child(title)
	time_label = Label.new()
	time_label.add_theme_font_size_override("font_size", 21)
	time_label.add_theme_color_override("font_color", Color("103b38"))
	top.add_child(time_label)
	status_label = Label.new()
	status_label.text = "Menghubungkan sesi ujian..."
	status_label.add_theme_color_override("font_color", Color("103b38"))
	top.add_child(status_label)
	var panel = PanelContainer.new()
	panel.position = Vector2(20, 485)
	panel.size = Vector2(680, 215)
	layer.add_child(panel)
	var margin = MarginContainer.new()
	for side in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, 14)
	panel.add_child(margin)
	var content = VBoxContainer.new()
	margin.add_child(content)
	selection_label = Label.new()
	selection_label.text = "Klik objek 3D atau pilih tombol 1-%d." % TYPES.size()
	selection_label.add_theme_font_size_override("font_size", 20)
	content.add_child(selection_label)
	detail_label = Label.new()
	detail_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	detail_label.custom_minimum_size = Vector2(640, 45)
	detail_label.text = "Pilih objek untuk membaca tindakan. Klik lagi untuk tindakan lain pada objek yang sama."
	content.add_child(detail_label)
	var row = HBoxContainer.new()
	content.add_child(row)
	for i in range(TYPES.size()):
		var button = Button.new()
		button.text = NAMES[i]
		button.pressed.connect(select_action.bind(i))
		row.add_child(button)
	confirm_button = Button.new()
	confirm_button.text = "Pilih tindakan terlebih dahulu"
	confirm_button.disabled = true
	confirm_button.pressed.connect(send_action)
	content.add_child(confirm_button)

func select_action(index: int):
	if index < 0 or index >= TYPES.size():
		return
	if not pending.is_empty() and pending.get("tipeAksi") != TYPES[index]:
		status_label.text = "Konfirmasi ulang tindakan sebelumnya sebelum memilih objek lain."
		return
	selected = index
	for i in range(objects.size()):
		var material = objects[i].material_override as StandardMaterial3D
		material.emission_enabled = objects[i] == objects[index]
		material.emission = Color("399b78")
		material.emission_energy_multiplier = 0.35
	var action = find_action()
	selection_label.text = str(action.get("label", NAMES[index]))
	detail_label.text = str(action.get("detail", "Menunggu konfigurasi server."))
	confirm_button.text = "Catat tindakan ke server"
	notify_state()

func find_action() -> Dictionary:
	if selected < 0:
		return {}
	for action in actions:
		if action.get("tipeAksi") == TYPES[selected]:
			return action
	return {}

func _unhandled_input(event):
	if event is InputEventKey and event.pressed and event.keycode >= KEY_1 and event.keycode <= KEY_4:
		select_action(event.keycode - KEY_1)
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		var origin = camera.project_ray_origin(event.position)
		var query = PhysicsRayQueryParameters3D.create(origin, origin + camera.project_ray_normal(event.position) * 100)
		var hit = get_world_3d().direct_space_state.intersect_ray(query)
		if hit and hit.collider.has_meta("action"):
			select_action(hit.collider.get_meta("action"))
		elif hit and hit.collider.has_meta("actions"):
			var indices: Array = hit.collider.get_meta("actions")
			var next_index = (indices.find(selected) + 1) % indices.size()
			select_action(int(indices[next_index]))

func _process(delta):
	if bridge and context.is_empty():
		var value = JSON.parse_string(str(bridge.osceGetContext()))
		if value is Dictionary:
			context = value
	if bridge:
		locked_by_parent = bool(bridge.osceParentLocked)
	remaining = maxf(0, remaining - delta)
	time_label.text = "WAKTU SERVER  %02d:%02d" % [int(remaining) / 60, int(remaining) % 60]
	confirm_button.disabled = not verified or locked_by_parent or remaining <= 0 or selected < 0 or busy or find_action().is_empty()
	if locked_by_parent or (configured and remaining <= 0):
		status_label.text = "STATION TERKUNCI - tindakan dinonaktifkan."
	poll_elapsed += delta
	if not context.is_empty() and poll_elapsed >= 3 and poll.get_http_client_status() == HTTPClient.STATUS_DISCONNECTED:
		poll_elapsed = 0
		var error = poll.request(context.origin + "/api/participant/attempts/" + context.attemptId, headers())
		if error != OK:
			verified = false

func headers() -> PackedStringArray:
	return PackedStringArray(["Authorization: Bearer " + str(context.get("token", "")), "Content-Type: application/json"])

func on_poll(result, code, _headers, body):
	var data = JSON.parse_string(body.get_string_from_utf8())
	verified = result == HTTPRequest.RESULT_SUCCESS and code == 200 and data is Dictionary
	if not verified:
		status_label.text = "Koneksi server gagal. Tindakan dikunci; mencoba lagi..."
		notify_state()
		return
	configured = true
	actions = data.get("scenario", {}).get("aksiTersedia", [])
	remaining = float(data.get("attempt", {}).get("sisaWaktuDetik", 0))
	verified = data.get("attempt", {}).get("status") == "BERJALAN" and not definition.is_empty() and data.get("scenario", {}).get("kodeSkenario") == definition.get("code")
	for log_item in data.get("actionLogs", []):
		if log_item.get("isValid", false):
			completed[log_item.get("tipeAksi")] = true
	if verified and remaining > 0:
		status_label.text = "Terhubung ke server | %d jenis tindakan tersimpan" % completed.size()
	notify_state()

func send_action():
	if confirm_button.disabled or context.is_empty():
		return
	var action = find_action()
	if pending.is_empty():
		pending = {"tipeAksi": action.tipeAksi, "payload": {"objekId": action.get("objekId", ""), "sumber": "godot-4.3"}, "clientTimestamp": Time.get_datetime_string_from_system(true) + "Z", "idempotencyKey": Crypto.new().generate_random_bytes(16).hex_encode()}
	busy = true
	status_label.text = "Menyimpan tindakan..."
	notify_state()
	var error = action_request.request(context.origin + "/api/participant/attempts/" + context.attemptId + "/actions", headers(), HTTPClient.METHOD_POST, JSON.stringify(pending))
	if error != OK:
		busy = false
		status_label.text = "Gagal mengirim. Pilih tindakan yang sama untuk mencoba lagi."
		notify_state()

func on_action(result, code, _headers, body):
	busy = false
	var data = JSON.parse_string(body.get_string_from_utf8())
	if result == HTTPRequest.RESULT_SUCCESS and (code == 200 or code == 201):
		completed[pending.get("tipeAksi")] = true
		pending = {}
		status_label.text = "Tindakan berhasil disimpan di server."
	elif code == 401 or code == 403 or code == 409:
		verified = false
		pending = {}
		status_label.text = "Tindakan ditolak server. Periksa status station."
	else:
		status_label.text = "Belum terkonfirmasi. Ulangi untuk mengirim tanpa duplikasi."
	if data is Dictionary and data.has("error"):
		detail_label.text = str(data.error.get("message", "Tindakan ditolak."))
	poll_elapsed = 3
	notify_state(true)

func notify_state(action_changed: bool = false):
	if bridge:
		bridge.osceNotify(JSON.stringify({"ready": configured, "station": station_number, "scenario": definition.get("code", ""), "attemptId": context.get("attemptId", ""), "locked": not verified or remaining <= 0 or locked_by_parent, "selected": selected, "completed": completed.keys(), "saving": busy, "pending": not pending.is_empty(), "actionChanged": action_changed}))
