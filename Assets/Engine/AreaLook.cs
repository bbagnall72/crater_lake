using UnityEngine;

namespace CraterLake
{
    /// <summary>Optional Unity dressing for a single shared story area.</summary>
    public abstract class AreaLook : MonoBehaviour
    {
        public abstract string AreaId { get; }
        public abstract void Enter();
        public abstract void Leave();
    }
}
