using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.XR;
using UnityEngine.XR.OpenXR.Features.Meta;

namespace CraterLake
{
    public sealed class QuestProof : MonoBehaviour
    {
        private const int RefreshRate = 72;
        private const float FloorEdge = 10.5f;
        private const string LeftTouch = "<OculusTouchController>{LeftHand}";
        private const string RightTouch = "<OculusTouchController>{RightHand}";

        [SerializeField] private CharacterController body;
        [SerializeField] private Transform trackingSpace;
        [SerializeField] private Transform head;
        [SerializeField] private Renderer left;
        [SerializeField] private Renderer right;
        [SerializeField] private TextMesh fps;

        private readonly List<XRDisplaySubsystem> displays = new();
        private readonly List<XRInputSubsystem> inputs = new();
        private readonly InputAction move = new("Walk", binding: LeftTouch + "/thumbstick");
        private readonly InputAction leftTracked = new("Left Tracked", binding: LeftTouch + "/isTracked");
        private readonly InputAction rightTracked = new("Right Tracked", binding: RightTouch + "/isTracked");
        private XRDisplaySubsystem configuredDisplay;
        private XRInputSubsystem trackedInput;
        private float nextDisplayCheck;
        private float elapsed;
        private int frames;

        // The later JavaScript bridge can read the web export from Application.streamingAssetsPath.
        public void Setup(CharacterController controller, Transform space, Transform camera,
            Renderer leftHand, Renderer rightHand, TextMesh counter)
        {
            body = controller;
            trackingSpace = space;
            head = camera;
            left = leftHand;
            right = rightHand;
            fps = counter;
        }

        private void OnEnable()
        {
            Application.targetFrameRate = RefreshRate;
            move.Enable();
            leftTracked.Enable();
            rightTracked.Enable();
        }

        private void OnDisable()
        {
            move.Disable();
            leftTracked.Disable();
            rightTracked.Disable();
            if (trackedInput != null)
                trackedInput.trackingOriginUpdated -= UpdateTrackingHeight;
            trackedInput = null;
            configuredDisplay = null;
            nextDisplayCheck = 0;
        }

        private void OnDestroy()
        {
            move.Dispose();
            leftTracked.Dispose();
            rightTracked.Dispose();
        }

        private void Update()
        {
            if (Time.unscaledTime >= nextDisplayCheck)
            {
                nextDisplayCheck = Time.unscaledTime + 0.5f;
                ConfigureTracking();
                ConfigureDisplay();
            }

            left.enabled = leftTracked.IsPressed();
            right.enabled = rightTracked.IsPressed();
            var stick = Vector2.ClampMagnitude(move.ReadValue<Vector2>(), 1);
            if (stick.sqrMagnitude > 0.01f)
                Walk(stick);

            elapsed += Time.unscaledDeltaTime;
            frames++;
            if (elapsed >= 0.5f)
            {
                fps.text = $"{frames / elapsed:0} FPS";
                elapsed = 0;
                frames = 0;
            }
        }

        private void Walk(Vector2 stick)
        {
            var heading = Quaternion.Euler(0, head.eulerAngles.y, 0);
            var step = heading * new Vector3(stick.x, 0, stick.y) * (1.5f * Time.deltaTime);
            var position = transform.position;
            step.x = Mathf.Clamp(position.x + step.x, -FloorEdge, FloorEdge) - position.x;
            step.z = Mathf.Clamp(position.z + step.z, -FloorEdge, FloorEdge) - position.z;
            body.Move(step);
        }

        private void ConfigureTracking()
        {
            if (trackedInput != null && trackedInput.running)
                return;
            if (trackedInput != null)
                trackedInput.trackingOriginUpdated -= UpdateTrackingHeight;
            trackedInput = null;

            SubsystemManager.GetSubsystems(inputs);
            foreach (var input in inputs)
            {
                if (!input.running)
                    continue;
                trackedInput = input;
                input.trackingOriginUpdated += UpdateTrackingHeight;
                input.TrySetTrackingOriginMode(TrackingOriginModeFlags.Floor);
                UpdateTrackingHeight(input);
                break;
            }
        }

        private void UpdateTrackingHeight(XRInputSubsystem input)
        {
            trackingSpace.localPosition = input.GetTrackingOriginMode() == TrackingOriginModeFlags.Device
                ? Vector3.up * 1.65f : Vector3.zero;
        }

        private void ConfigureDisplay()
        {
            if (configuredDisplay != null && configuredDisplay.running)
                return;

            SubsystemManager.GetSubsystems(displays);
            foreach (var display in displays)
            {
                if (!display.running)
                    continue;
                // The default flags select fixed foveation. 0.5 selects medium on Quest.
                display.foveatedRenderingLevel = 0.5f;
                if (display.TryRequestDisplayRefreshRate(RefreshRate))
                    configuredDisplay = display;
                break;
            }
        }
    }
}
