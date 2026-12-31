from math import asin, sqrt, pi, sin, cos
from mathutils import Euler, Quaternion, Vector


def animate(rig, scene):
    scene.render.fps = 24
    rig.animation_data_create()
    for name, end in dict(
        idle=96,
        walk=24,
        fish=96,
        reel=18,
        sit=2,
        sit_idle=144,
        sit_down=36,
        wave=60,
        point=48,
        talk=72,
        look=96,
        roast=144,
        welcome=144,
    ).items():
        rig.animation_data.action = None
        for frame in range(0, end + 1, 1 if name == "walk" else 2):
            t = 2 * pi * frame / end
            pulse = sin(t)
            reach = sin(t / 2) ** 2

            def hold(speed):
                v = min(1, speed * reach)
                return v * v * (3 - 2 * v)

            point = hold(2.6) if name == "point" else 0
            wave = hold(2.3) if name == "wave" else 0
            gesture = wave + point
            sit = float(name.startswith("sit"))
            if name == "sit_down":
                sit = (1 - cos(t / 2)) / 2
            walk = name == "walk"
            breath = 0 if name in ("sit", "sit_down") else pulse

            def pose(b, x=0, y=0, z=0):
                p = rig.pose.bones[b]
                # Rest axes X, Z, -Y.
                p.rotation_quaternion = Euler((x, z, -y), "XZY").to_quaternion()
                p.keyframe_insert("rotation_quaternion", frame=frame)
                return p

            hip = pose("hips")
            # The support ankle travels exactly 55 cm backwards in half a second.
            support = 1.1 * (0.25 - (frame / 24 + 0.25) % 0.5)
            height = sqrt((260 / 360) ** 2 - support**2)
            # Follow the support leg. The seated transition starts in front of the chair.
            drop = (132 * (1 - cos(1.546 * sit)) + 128 * (1 - cos(0.28 * sit))) / 360
            forward = -0.09 * sit
            if name == "sit_down":
                forward = 0.375 - (132 * sin(1.546 * sit) + 128 * sin(0.28 * sit)) / 360
            hip.location = (
                0 if walk else 0.009 * breath * (1 - 0.65 * sit) - 0.028 * gesture,
                height - 260 / 360 if walk else -drop - 0.004 * sit,
                forward,
            )
            hip.keyframe_insert("location", frame=frame)
            lean = (
                -0.19 * sit
                + 0.006 * breath
                + (0.45 * reach if name == "sit_down" else 0)
            )
            spine = pose("spine", lean)
            spine.location.y = -0.1 * sit
            spine.keyframe_insert("location", frame=frame)
            chest = pose(
                "chest",
                0.06 * sit + 0.007 * breath,
                0.055 * wave + 0.045 * point,
                -0.15 * pulse if walk else -0.25 * point + 0.10 * wave,
            )
            chest.location.y = -0.034 * sit
            chest.keyframe_insert("location", frame=frame)
            pose(
                "head",
                0.08 * sit,
                0,
                -0.69 * point
                + (0.55 if name == "look" else 0.18) * breath * (1 - gesture),
            )
            for s, side in [(1, "L"), (-1, "R")]:
                swing = s * pulse if walk else 0
                bend = max(0, s * cos(t)) if walk else 0
                thigh = -1.546 * sit - 0.38 * swing - 0.29 * bend
                shin = 1.266 * sit + 0.78 * bend
                if walk:
                    u = (frame / 24 + (0.75 if s == 1 else 0.25)) % 1
                    if u < 0.5:
                        thigh = -asin((0.275 - 1.1 * u) * 360 / 260)
                        shin = 0
                    else:
                        thigh = 0.391 * cos(2 * pi * (u - 0.5)) - 0.53 * bend
                        shin = 1.0 * bend
                pose("thigh" + side, thigh, -s * 0.07 * sit)
                pose("shin" + side, shin)
                pose("foot" + side, -thigh - shin)
                lift = gesture if side == "R" and name in ("point", "wave") else 0
                if name == "welcome" and side == "R":
                    lift = max(0, -cos(t)) ** 2
                talk = reach * (0.6 + 0.25 * s * sin(3 * t)) if name == "talk" else 0
                pitch = 0.31 * swing + 0.04 - 0.06 * sit - lift * 1.38 - talk * 0.6
                spread = 0.755 - 0.075 * sit - 0.24 * lift
                pose("arm" + side, pitch, s * spread)
                pose(
                    "lower" + side,
                    -0.25
                    - 1.19 * sit
                    - talk
                    - (1.32 * lift if name in ("wave", "welcome") else 0),
                    s * (0.12 - 0.08 * max(sit, lift)),
                )
                pose(
                    "hand" + side,
                    0.125 * sit,
                    s * 0.29 * sin(4 * t) * lift if name in ("wave", "welcome") else 0,
                )
                pose(
                    "digits" + side,
                    0,
                    s * (0.26 - 0.12 * sit + lift * (1.19 if point else -0.23)),
                )
                pose(
                    "tips" + side,
                    0,
                    s * (0.09 + 0.04 * sit + lift * (1.45 if point else -0.06)),
                )
                pose("index" + side, 0, s * (0.30 - 0.21 * sit - 0.30 * lift))
                shoulder = pose("shoulder" + side)
                shoulder.location.y = -0.019 * sit + 0.032 * lift
                shoulder.keyframe_insert("location", frame=frame)
                if lift:
                    arm = rig.pose.bones["arm" + side]
                    fore = rig.pose.bones["lower" + side]
                    raised = name in ("wave", "welcome")
                    upper = Euler(
                        (
                            -1.12 if raised else -1.58,
                            0,
                            -s * (0.16 if raised else 0.82),
                        ),
                        "ZXY",
                    ).to_quaternion()
                    lower = Euler(
                        (-2.97 if raised else -1.56, 0, -s * 0.84), "ZXY"
                    ).to_quaternion()
                    if point:
                        hand = rig.pose.bones["handR"]
                        hand.rotation_quaternion @= Quaternion(
                            (-0.78, -0.625, 0), 0.77 * point
                        )
                        hand.keyframe_insert("rotation_quaternion", frame=frame)
                        # The bend is to his right and slightly in front of him.
                        upper = Vector((-0.776, -0.63, 0)).rotation_difference(
                            Vector((-0.68, -0.08, 0.73))
                        )
                        lower = Vector((-0.745, -0.668, 0)).rotation_difference(
                            Vector((-0.52, 0.04, 0.85))
                        )
                    if wave:
                        lower = Euler((0, 0, 0.28 * sin(4 * t))).to_quaternion() @ lower
                        hand = rig.pose.bones["handR"]
                        hand.rotation_quaternion @= Quaternion(
                            (-0.78, -0.625, 0), 1.52 * wave
                        )
                        hand.keyframe_insert("rotation_quaternion", frame=frame)
                    for joint, target in [
                        (arm, upper),
                        (fore, upper.inverted() @ lower),
                    ]:
                        joint.rotation_quaternion = joint.rotation_quaternion.slerp(
                            target, lift
                        )
                        joint.keyframe_insert("rotation_quaternion", frame=frame)
                if name in ("roast", "welcome") and side == "L":
                    roll = reach**8 if name == "roast" else 0
                    upper = Euler((-0.32, 0, -0.71), "ZXY").to_quaternion()
                    lower = Euler(
                        (-1.32 - 0.09 * roll, 0, -0.94), "ZXY"
                    ).to_quaternion()
                    for joint, target in [
                        ("armL", upper),
                        ("lowerL", upper.inverted() @ lower),
                    ]:
                        bone = rig.pose.bones[joint]
                        bone.rotation_quaternion = target
                        bone.keyframe_insert("rotation_quaternion", frame=frame)
                    pose("handL", -0.12, 0.48 * roll, 0.38 * roll)
                    pose("digitsL", 0, 1.92)
                    pose("indexL", 0, 1.78)
                if name in ("fish", "reel"):
                    wind = float(name == "reel" and s == -1)
                    upper = Euler((-0.28, 0, -s * 0.96), "ZXY").to_quaternion()
                    lower = Euler(
                        (
                            -1.25 + 0.21 * wind * pulse,
                            0,
                            -s * (1.36 + 0.14 * wind * cos(t)),
                        ),
                        "ZXY",
                    ).to_quaternion()
                    for joint, target in [
                        ("arm" + side, upper),
                        ("lower" + side, upper.inverted() @ lower),
                    ]:
                        bone = rig.pose.bones[joint]
                        bone.rotation_quaternion = target
                        bone.keyframe_insert("rotation_quaternion", frame=frame)
                    pose("digits" + side, 0, s * 1.85)
                    pose("index" + side, 0, s * 1.65)
                if sit:
                    hand = rig.pose.bones["hand" + side]
                    hand.rotation_quaternion @= Quaternion(
                        (0.78 * s, -0.625, 0), s * 1.46 * sit
                    )
                    hand.keyframe_insert("rotation_quaternion", frame=frame)
                    # Orient the forearm along the fabric rest, independently of upper-arm roll.
                    arm = rig.pose.bones["arm" + side]
                    fore = rig.pose.bones["lower" + side]
                    upper = Euler((-0.36, 0, -s * 0.63), "ZXY").to_quaternion()
                    lower = Euler((-1.395, 0, -s * 0.84), "ZXY").to_quaternion()
                    for joint, target in [
                        (arm, upper),
                        (fore, upper.inverted() @ lower),
                    ]:
                        joint.rotation_quaternion = joint.rotation_quaternion.slerp(
                            target, sit
                        )
                        joint.keyframe_insert("rotation_quaternion", frame=frame)
            action = rig.animation_data.action
            action.name = name
            action.use_fake_user = True
