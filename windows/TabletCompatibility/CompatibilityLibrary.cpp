#include <Windows.h>
#include <Shellapi.h>
#include <mutex>
#include <winrt/Windows.Foundation.Collections.h>
#include "CompatibilityLibrary.h"
#include "../FieldMachine/Native/DesignDeliveryStorage.h"

namespace FieldMachine::Compatibility {
namespace {
using namespace Native;
using winrt::Windows::Data::Json::JsonArray;
std::mutex libraryLock; // Home and Files can ask for the list at the same time.

fs::path LibraryRoot(std::wstring machine) {
    for (auto &character : machine) {
        if (character < 32 || std::wstring_view(L"<>:\"/\\|?*").find(character) != std::wstring_view::npos) {
            character = L'_';
        }
    }
    while (!machine.empty() && (machine.back() == L'.' || machine.back() == L' ')) machine.pop_back();
    if (machine.empty()) machine = L"Machine";
    wchar_t *documents{};
    winrt::check_hresult(SHGetKnownFolderPath(FOLDERID_Documents, 0, nullptr, &documents));
    std::unique_ptr<wchar_t, decltype(&CoTaskMemFree)> owner(documents, CoTaskMemFree);
    const auto app = fs::path(owner.get()) / L"FIELD Machine";
    const auto root = app / machine;
    RejectReparsePoint(app);
    RejectReparsePoint(root);
    for (auto folder : {root / L"Received", root / L"Sent"}) {
        RejectReparsePoint(folder);
        fs::create_directories(folder);
    }
    return root;
}

// Never overwrites: a different file with the same name becomes "name (2).ext".
// A copy keeps its source's write time, which marks it as already saved.
fs::path KeepCopy(fs::path const &source, fs::path const &folder) {
    auto target = folder / source.filename();
    for (int number = 2; fs::exists(target); ++number) {
        RejectReparsePoint(target);
        if (fs::file_size(target) == fs::file_size(source) &&
            fs::last_write_time(target) == fs::last_write_time(source)) return target;
        target = folder / (source.stem().wstring() + L" (" + std::to_wstring(number) + L")" +
            source.extension().wstring());
    }
    fs::copy_file(source, target);
    return target;
}

// Only documents, images and design data are launched. Anything else, such as a
// program or script, is only highlighted in Explorer so a tap never runs it.
void OpenFile(fs::path const &file) {
    constexpr wchar_t const *Viewable[] = {L".pdf", L".doc", L".docx", L".xls", L".xlsx", L".csv",
        L".txt", L".jpg", L".jpeg", L".png", L".heic", L".dxf", L".dwg", L".xml", L".kml", L".kmz", L".zip"};
    auto extension = file.extension().wstring();
    CharLowerW(extension.data());
    for (auto allowed : Viewable) {
        if (extension == allowed && reinterpret_cast<INT_PTR>(ShellExecuteW(nullptr, L"open",
                file.c_str(), nullptr, nullptr, SW_SHOWNORMAL)) > 32) return;
    }
    const auto select = L"/select,\"" + file.wstring() + L"\"";
    if (reinterpret_cast<INT_PTR>(ShellExecuteW(nullptr, L"open", L"explorer.exe",
            select.c_str(), nullptr, SW_SHOWNORMAL)) <= 32) {
        throw winrt::hresult_error(E_FAIL);
    }
}

bool IsIdFolder(fs::directory_entry const &entry) {
    return entry.is_directory() && IsTransferId(entry.path().filename().string());
}

void SaveReceived(std::string const &scope, fs::path const &folder) {
    for (auto const &project : fs::directory_iterator(DesignRoot(scope))) {
        if (!IsIdFolder(project)) continue;
        RejectReparsePoint(project.path());
        for (auto const &version : fs::directory_iterator(project.path())) {
            if (!IsIdFolder(version)) continue;
            RejectReparsePoint(version.path());
            for (auto const &entry : fs::recursive_directory_iterator(version.path())) {
                RejectReparsePoint(entry.path());
                if (entry.is_regular_file()) KeepCopy(entry.path(), folder);
            }
        }
    }
}

void AppendFiles(JsonArray const &list, fs::path const &folder, wchar_t const *direction) {
    for (auto const &entry : fs::directory_iterator(folder)) {
        if (!entry.is_regular_file()) continue;
        // MSVC file times count 100 ns ticks from 1601. std::chrono::clock_cast is
        // avoided because it fails on Windows 10 build 17763.
        const auto millis = entry.last_write_time().time_since_epoch().count() / 10000 - 11644473600000LL;
        JsonObject file;
        file.SetNamedValue(L"name", JsonValue::CreateStringValue(entry.path().filename().wstring()));
        file.SetNamedValue(L"sizeBytes", JsonValue::CreateNumberValue(static_cast<double>(entry.file_size())));
        file.SetNamedValue(L"modifiedAt", JsonValue::CreateNumberValue(static_cast<double>(millis)));
        file.SetNamedValue(L"direction", JsonValue::CreateStringValue(direction));
        list.Append(file);
    }
}
}

winrt::Windows::Foundation::IAsyncOperation<IJsonValue> RunLibraryOperation(JsonObject message) {
    const auto operation = message.GetNamedString(L"operation");
    const std::wstring machine{message.GetNamedString(L"machine")};
    if (operation == L"openLibrary") {
        const auto root = LibraryRoot(machine);
        if (reinterpret_cast<INT_PTR>(ShellExecuteW(nullptr, L"open", root.c_str(),
                nullptr, nullptr, SW_SHOWNORMAL)) <= 32) {
            throw winrt::hresult_error(E_FAIL);
        }
        co_return JsonValue::CreateNullValue();
    }
    if (operation == L"openLibraryFile") {
        const std::wstring name{message.GetNamedString(L"name")};
        const auto direction = message.GetNamedString(L"direction");
        if (name.empty() || name == L".." || fs::path(name).filename().wstring() != name ||
            (direction != L"received" && direction != L"sent")) {
            throw winrt::hresult_invalid_argument();
        }
        const auto file = LibraryRoot(machine) / (direction == L"sent" ? L"Sent" : L"Received") / name;
        RejectReparsePoint(file);
        if (!fs::is_regular_file(file)) throw winrt::hresult_invalid_argument();
        OpenFile(file);
        co_return JsonValue::CreateNullValue();
    }
    const auto scope = winrt::to_string(message.GetNamedString(L"scope"));
    const auto transfer = winrt::to_string(message.GetNamedString(L"transferId", L""));
    co_await winrt::resume_background();
    std::lock_guard guard(libraryLock);
    const auto root = LibraryRoot(machine);
    if (operation == L"keepSent") {
        const auto staged = StagedFile(PendingTransfer(scope, transfer));
        const auto copy = KeepCopy(staged, root / L"Sent");
        fs::last_write_time(copy, fs::file_time_type::clock::now()); // Listed by send time.
        co_return JsonValue::CreateNullValue();
    }
    SaveReceived(scope, root / L"Received");
    JsonArray list;
    AppendFiles(list, root / L"Received", L"received");
    AppendFiles(list, root / L"Sent", L"sent");
    co_return list;
}
}
