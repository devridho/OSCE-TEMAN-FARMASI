extends RefCounted

func cylinder(room, at: Vector3, radius: float, height: float, color: Color):
	var node = MeshInstance3D.new()
	var mesh = CylinderMesh.new()
	mesh.top_radius = radius
	mesh.bottom_radius = radius
	mesh.height = height
	node.mesh = mesh
	var material = StandardMaterial3D.new()
	material.albedo_color = color
	node.material_override = material
	node.position = at
	room.add_child(node)
	return node

func build(room, at: Vector3, kind: String, color: Color) -> MeshInstance3D:
	var root: MeshInstance3D
	match kind:
		"cabinet":
			root = room.box(at, Vector3(2, 3.4, 1.2), color)
			for x in [-0.48, 0.48]:
				room.box(at + Vector3(x, 0, 0.62), Vector3(0.9, 3.15, 0.05), Color("8c9c9f"))
				room.box(at + Vector3(x * 0.45, -0.05, 0.73), Vector3(0.1, 0.5, 0.15), Color("344c56"))
				var keyhole = cylinder(room, at + Vector3(x, 0.55, 0.68), 0.13, 0.07, Color("e4c05c"))
				keyhole.rotation_degrees.x = 90
				room.box(at + Vector3(x, 0.55, 0.73), Vector3(0.025, 0.12, 0.02), Color("344c56"))
		"glucose_meter":
			root = room.box(at, Vector3(0.95, 0.35, 1.4), color)
			room.box(at + Vector3(0, 0.19, -0.2), Vector3(0.7, 0.035, 0.6), Color("bed8bd"))
			for x in [-0.18, 0.18]:
				room.box(at + Vector3(x, 0.215, -0.2), Vector3(0.15, 0.01, 0.35), Color("41695d"))
			cylinder(room, at + Vector3(0, 0.2, 0.4), 0.13, 0.05, Color("e8eeeb"))
			room.box(at + Vector3(0, 0.03, -0.95), Vector3(0.2, 0.05, 0.6), Color("fff9e5"))
		"coolbox":
			root = room.box(at, Vector3(1.6, 1, 1.25), color)
			room.box(at + Vector3(0, 0.56, 0), Vector3(1.75, 0.18, 1.4), Color("f0f4eb"))
			room.box(at + Vector3(0, 0.78, 0), Vector3(0.85, 0.12, 0.18), Color("2a5c75"))
			room.box(at + Vector3(0, 0, 0.64), Vector3(0.7, 0.42, 0.025), Color("e9f7fa"))
		"thermometer":
			root = room.box(at, Vector3(1.2, 0.7, 0.8), color)
			room.box(at + Vector3(0, 0.08, 0.42), Vector3(0.9, 0.35, 0.025), Color("254f5b"))
			for x in [-0.3, 0, 0.3]:
				room.box(at + Vector3(x, 0.08, 0.44), Vector3(0.12, 0.2, 0.01), Color("b5e5d5"))
			room.box(at + Vector3(0, -0.3, 0.85), Vector3(1.3, 0.03, 0.7), Color("fff8df"))
		"fridge":
			root = room.box(at, Vector3(2, 3.6, 1.2), color)
			room.box(at + Vector3(0, 0.1, 0.62), Vector3(1.65, 2.8, 0.04), Color("488a9c"))
			room.box(at + Vector3(0.85, 0, 0.72), Vector3(0.1, 1.1, 0.13), Color("e0e9e9"))
			for level in range(3):
				room.box(at + Vector3(0, -1 + level * 0.85, 0.72), Vector3(1.5, 0.08, 0.12), Color("e4f3ee"))
				for j in range(4):
					cylinder(room, at + Vector3(-0.5 + j * 0.33, -0.7 + level * 0.85, 0.72), 0.1, 0.4, Color("d5e9bc"))
		"inhaler":
			root = room.box(at, Vector3(0.7, 1.1, 0.55), color)
			cylinder(room, at + Vector3(0, 0.65, 0), 0.23, 0.3, Color("d4dde1"))
			room.box(at + Vector3(0, -0.36, 0.4), Vector3(0.7, 0.36, 0.7), color)
			room.box(at + Vector3(0, -0.36, 0.76), Vector3(0.5, 0.2, 0.035), Color("254d68"))
			room.box(at + Vector3(0, 0.12, 0.29), Vector3(0.45, 0.45, 0.02), Color("fff5d5"))
		"bottle":
			root = cylinder(room, at, 0.42, 1, color)
			cylinder(room, at + Vector3(0, 0.58, 0), 0.3, 0.18, Color("f5ecda"))
			room.box(at + Vector3(0, 0.02, 0.42), Vector3(0.6, 0.45, 0.03), Color("fffbe8"))
		"beaker":
			root = cylinder(room, at, 0.5, 1, color)
			cylinder(room, at + Vector3(0, 0.5, 0), 0.43, 0.025, Color("d3eff4"))
			for i in range(5):
				room.box(at + Vector3(0.18, -0.3 + i * 0.15, 0.47), Vector3(0.23, 0.025, 0.025), Color("33616e"))
		"document", "yellow_form":
			root = room.box(at, Vector3(1.5, 0.1, 1.4), color)
			room.box(at + Vector3(0, 0.07, 0), Vector3(1.3, 0.025, 1.2), Color("ffe598") if kind == "yellow_form" else Color("fffbe8"))
			room.box(at + Vector3(0, 0.1, -0.55), Vector3(0.5, 0.08, 0.15), Color("60858b"))
			for i in range(5):
				room.box(at + Vector3(0, 0.09, -0.35 + i * 0.18), Vector3(1, 0.01, 0.025), Color("6e9b92"))
		"shelf":
			root = room.box(at + Vector3(0, 0, -0.25), Vector3(1.9, 1.6, 0.12), color)
			for level in range(3):
				room.box(at + Vector3(0, -0.7 + level * 0.5, 0.1), Vector3(1.9, 0.1, 0.75), color)
				for j in range(4):
					room.box(at + Vector3(-0.68 + j * 0.45, -0.48 + level * 0.5, 0.1), Vector3(0.27, 0.35, 0.28), Color("6ab9a2") if j % 2 == 0 else Color("f1c46c"))
		"patient":
			root = cylinder(room, at, 0.38, 1.1, color)
			var head = MeshInstance3D.new()
			var sphere = SphereMesh.new()
			sphere.radius = 0.32
			sphere.height = 0.64
			head.mesh = sphere
			head.position = at + Vector3(0, 0.9, 0)
			var skin = StandardMaterial3D.new()
			skin.albedo_color = Color("c99670")
			head.material_override = skin
			room.add_child(head)
			room.box(at + Vector3(0, -0.6, 0), Vector3(1.2, 0.15, 1), Color("47666d"))
			room.box(at + Vector3(0, 0, -0.5), Vector3(1.2, 1.4, 0.12), Color("47666d"))
			for x in [-0.3, 0.3]:
				room.box(at + Vector3(x, -0.85, 0.25), Vector3(0.22, 0.6, 0.3), Color("344b64"))
				var arm = cylinder(room, at + Vector3(x * 1.7, -0.05, 0), 0.11, 0.8, color)
				arm.rotation_degrees.z = x * 40
		"medicine":
			root = room.box(at, Vector3(1.5, 0.9, 0.5), color)
			room.box(at + Vector3(0, 0.1, 0.26), Vector3(1.25, 0.45, 0.02), Color("fffdf2"))
			room.box(at + Vector3(0, -0.21, 0.28), Vector3(0.85, 0.08, 0.02), Color("3e6975"))
		"leaflet":
			root = room.box(at, Vector3(1.6, 0.06, 1.35), color)
			for j in range(3):
				room.box(at + Vector3(-0.5 + j * 0.5, 0.045, 0), Vector3(0.45, 0.025, 1.2), Color("fffce8"))
				for i in range(4):
					room.box(at + Vector3(-0.5 + j * 0.5, 0.065, -0.3 + i * 0.19), Vector3(0.32, 0.01, 0.035), Color("5a8d83"))
		"scale":
			root = room.box(at, Vector3(1.5, 0.35, 1.35), Color("e6eef0"))
			cylinder(room, at + Vector3(0, 0.24, 0), 0.55, 0.12, Color("77969e"))
			room.box(at + Vector3(0, 0.04, 0.69), Vector3(0.65, 0.18, 0.03), Color("184b5c"))
		"mortar":
			root = cylinder(room, at, 0.65, 0.65, Color("e6e4d4"))
			cylinder(room, at + Vector3(0, 0.33, 0), 0.51, 0.025, Color("c3c0ab"))
			var pestle = cylinder(room, at + Vector3(0.2, 0.6, 0), 0.12, 0.85, Color("faf4dc"))
			pestle.rotation_degrees.z = -35
		"packets":
			root = room.box(at, Vector3(1.6, 0.08, 1.35), color)
			for i in range(2):
				for j in range(5):
					room.box(at + Vector3(-0.6 + j * 0.3, 0.08, -0.35 + i * 0.65), Vector3(0.23, 0.12, 0.5), Color("fffae8"))
		_:
			root = room.box(at, Vector3(1.3, 0.2, 1.3), color)
	return root
