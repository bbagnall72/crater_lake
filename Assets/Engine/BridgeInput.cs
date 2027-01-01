using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.XR;
using UnityEngine.XR.OpenXR.Features.Meta;
using CommonUsages = UnityEngine.XR.CommonUsages;
using Device = UnityEngine.XR.InputDevice;

namespace CraterLake
{
    internal sealed class BridgeInput : System.IDisposable
    {
        private readonly List<XRDisplaySubsystem> displays = new();
        private readonly List<XRInputSubsystem> inputs = new();
        private readonly InputAction[] aim = new InputAction[4];
        private float poll;
        private XRDisplaySubsystem display;
        private XRInputSubsystem input;

        internal BridgeInput()
        {
            for (var i = 0; i < 2; i++)
            {
                var path = i == 0 ? "<OculusTouchController>{LeftHand}" : "<OculusTouchController>{RightHand}";
                aim[i * 2] = new InputAction(binding: path + "/pointerPosition");
                aim[i * 2 + 1] = new InputAction(binding: path + "/pointerRotation");
                aim[i * 2].Enable();
                aim[i * 2 + 1].Enable();
            }
        }

        internal void Configure()
        {
            if (Time.unscaledTime < poll) return;
            poll = Time.unscaledTime + 0.5f;
            SubsystemManager.GetSubsystems(inputs);
            foreach (var active in inputs)
                if (active.running && active != input)
                {
                    active.TrySetTrackingOriginMode(TrackingOriginModeFlags.Floor);
                    input = active;
                    break;
                }
            SubsystemManager.GetSubsystems(displays);
            foreach (var active in displays)
                if (active.running && active != display)
                {
                    display = active;
                    display.foveatedRenderingLevel = 0.5f;
                    if (MetaOpenXRDisplaySubsystemExtensions.TryGetSupportedDisplayRefreshRates(display, Unity.Collections.Allocator.Temp, out var rates))
                    {
                        using (rates)
                            foreach (var rate in rates)
                                if (Mathf.Abs(72 - rate) < 0.1f)
                                {
                                    MetaOpenXRDisplaySubsystemExtensions.TryRequestDisplayRefreshRate(display, rate);
                                    break;
                                }
                    }
                    break;
                }
        }

        internal void Read(double[] packet, Transform camera)
        {
            packet[0] = 0;
            var head = InputDevices.GetDeviceAtXRNode(XRNode.Head);
            if (head.TryGetFeatureValue(CommonUsages.isTracked, out var tracked) && tracked)
                Space.Pose(packet, 0, camera.localPosition, camera.localRotation);
            Hand(packet, 8, XRNode.LeftHand, 0);
            Hand(packet, 38, XRNode.RightHand, 2);
        }

        private void Hand(double[] p, int at, XRNode hand, int action)
        {
            var device = InputDevices.GetDeviceAtXRNode(hand);
            p[at] = 0;
            p[at + 8] = 0;
            if (!Pressed(device, CommonUsages.isTracked)) return;
            if (device.TryGetFeatureValue(CommonUsages.devicePosition, out var position) &&
                device.TryGetFeatureValue(CommonUsages.deviceRotation, out var rotation))
                Space.Pose(p, at, position, rotation);
            var pointer = aim[action + 1].ReadValue<Quaternion>();
            if (pointer != default) Space.Pose(p, at + 8, aim[action].ReadValue<Vector3>(), pointer);
            device.TryGetFeatureValue(CommonUsages.primary2DAxis, out var axes);
            p[at + 16] = axes.x; p[at + 17] = -axes.y;
            device.TryGetFeatureValue(CommonUsages.trigger, out var trigger);
            device.TryGetFeatureValue(CommonUsages.grip, out var grip);
            Button(p, at + 18, trigger, Pressed(device, CommonUsages.triggerButton), false);
            Button(p, at + 20, grip, Pressed(device, CommonUsages.gripButton), false);
            Button(p, at + 22, 0, false, false);
            Button(p, at + 24, -1, Pressed(device, CommonUsages.primary2DAxisClick), Pressed(device, CommonUsages.primary2DAxisTouch));
            Button(p, at + 26, -1, Pressed(device, CommonUsages.primaryButton), Pressed(device, CommonUsages.primaryTouch));
            Button(p, at + 28, -1, Pressed(device, CommonUsages.secondaryButton), Pressed(device, CommonUsages.secondaryTouch));
        }

        private static void Button(double[] p, int at, float value, bool pressed, bool touched)
        {
            p[at] = value >= 0 ? value : pressed ? 1 : 0;
            p[at + 1] = (pressed ? 1 : 0) | (pressed || touched ? 2 : 0);
        }

        private static bool Pressed(Device device, InputFeatureUsage<bool> usage) =>
            device.TryGetFeatureValue(usage, out var value) && value;

        internal static void Buzz(bool left, float strength, float ms) =>
            InputDevices.GetDeviceAtXRNode(left ? XRNode.LeftHand : XRNode.RightHand)
                .SendHapticImpulse(0, Mathf.Clamp01(strength), ms / 1000);

        public void Dispose()
        {
            foreach (var action in aim) action.Dispose();
        }
    }
}
