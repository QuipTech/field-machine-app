#include <Windows.h>
#include <CommCtrl.h>
#include "CompatibilityFileBridge.h"
#include "CompatibilityContent.h"

// Tells the page when the tablet is about to sleep, shut down or sign out, and
// when it wakes, so the app can report the machine off duty or on duty. For
// sleep and shutdown it waits briefly for the page's acknowledgement, pumping
// messages so WebView2 can deliver it. Windows allows only a few seconds, so
// this is best effort.
namespace FieldMachine::Compatibility {
namespace {
constexpr UINT_PTR SubclassId = 1;
// Windows gives a suspending app about two seconds and shows "this app is
// preventing shutdown" after about five.
constexpr DWORD SuspendWaitMs = 1800;
constexpr DWORD ShutdownWaitMs = 4000;
Microsoft::WRL::ComPtr<ICoreWebView2> powerView;
HPOWERNOTIFY suspendNotification = nullptr;
bool isAcknowledged = false;
bool isWaiting = false;

bool Post(const wchar_t *event) {
    if (!powerView || !HasLoadedCompatibilityResources()) return false;
    try {
        JsonObject message;
        message.SetNamedValue(L"type", JsonValue::CreateStringValue(L"field-power"));
        message.SetNamedValue(L"event", JsonValue::CreateStringValue(event));
        return SUCCEEDED(powerView->PostWebMessageAsJson(message.Stringify().c_str()));
    } catch (...) {
        return false;
    }
}

void PostAndWait(const wchar_t *event, DWORD waitMs) {
    // Both sleep and shutdown can arrive while already waiting; send once.
    if (isWaiting) return;
    isAcknowledged = false;
    if (!Post(event)) return;
    isWaiting = true;
    const ULONGLONG deadline = GetTickCount64() + waitMs;
    for (ULONGLONG now = GetTickCount64(); !isAcknowledged && now < deadline; now = GetTickCount64()) {
        MsgWaitForMultipleObjects(0, nullptr, FALSE, static_cast<DWORD>(deadline - now), QS_ALLINPUT);
        MSG message{};
        while (!isAcknowledged && PeekMessageW(&message, nullptr, 0, 0, PM_REMOVE)) {
            if (message.message == WM_QUIT) {
                // Leave WM_QUIT for the main loop.
                PostQuitMessage(static_cast<int>(message.wParam));
                isWaiting = false;
                return;
            }
            TranslateMessage(&message);
            DispatchMessageW(&message);
        }
    }
    isWaiting = false;
}

LRESULT CALLBACK PowerProc(HWND window, UINT message, WPARAM wparam, LPARAM lparam, UINT_PTR, DWORD_PTR) {
    if (message == WM_POWERBROADCAST && wparam == PBT_APMSUSPEND) PostAndWait(L"suspend", SuspendWaitMs);
    if (message == WM_POWERBROADCAST && wparam == PBT_APMRESUMEAUTOMATIC) Post(L"resume");
    if (message == WM_QUERYENDSESSION) PostAndWait(L"shutdown", ShutdownWaitMs);
    if (message == WM_DESTROY) {
        if (suspendNotification) UnregisterSuspendResumeNotification(suspendNotification);
        suspendNotification = nullptr;
        powerView.Reset();
        RemoveWindowSubclass(window, PowerProc, SubclassId);
    }
    return DefSubclassProc(window, message, wparam, lparam);
}
}

void AcknowledgePowerEvent() noexcept {
    isAcknowledged = true;
}

void RegisterPowerEvents(ICoreWebView2 *view, HWND window) {
    powerView = view;
    // Also delivers suspend and resume on Modern Standby tablets.
    suspendNotification = RegisterSuspendResumeNotification(window, DEVICE_NOTIFY_WINDOW_HANDLE);
    SetWindowSubclass(window, PowerProc, SubclassId, 0);
}
}
