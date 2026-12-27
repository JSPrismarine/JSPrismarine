const data = [
    { variant: 'Editor::Network::StructureMetadataListPayload', b64: 'AA==', routeToManager: false },
    {
        variant: 'Editor::Network::LogMessageListPayload',
        b64: 'AQD9AVBsdWdpbiBEaXNjb3ZlcmVkIFtyZXNvdXJjZVBhY2suZWRpdG9yLnNlcnZlci5uYW1lXSBQYWNrSWQgWzMyMjIwNjZlLTc5ZDAtNDU3My05ZTE1LTkzNDcyZDMyY2JkNV8wLjAuMV0gTW9kdWxlSWQgWzY4YzE4YmEyLWNiYTMtNGFhZS05YWY0LWZjYWU2YjczMzMyNV0KDQAEaW5mbwZnbG9iYWwCCkNvbnRlbnRMb2cJU2NyaXB0aW5nB21lc3NhZ2UA',
        routeToManager: false
    },
    { variant: 'Editor::Network::EditorReplicationClientInitPayload', b64: 'AA==', routeToManager: false },
    {
        variant: 'Editor::Network::FeatureFlagBulkSyncPayload',
        b64: 'AhZlZGl0b3IuZGVkaWNhdGVkU2VydmVyAQEGc2VydmVyBm5hdGl2ZUVEZWRpY2F0ZWQgU2VydmVyOiB0aGUgZWRpdG9yIHNlc3Npb24gaXMgaG9zdGVkIGJ5IGEgZGVkaWNhdGVkIHNlcnZlci4BFGVkaXRvci5leHBvcnRFbmFibGVkAAAGc2VydmVyBm5hdGl2ZUdFZGl0b3IgZXhwb3J0OiBjb25maWd1cmVkIGJ5IGVkaXRvci1lbmFibGUtZXhwb3J0IGluIHNlcnZlci5wcm9wZXJ0aWVzLgE=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::ClipboardServiceInitializationPayload',
        b64: 'JDk4MjkxY2Y4LWU5ZjctNGI0Ni05YTc3LThlODgzOWVjYzFhOA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::CursorServiceCreateCursorPayload',
        b64: 'BWJsb2NrBWJsb2NrBW1vdXNlAAAABQAAAAAAAAAAAAAAAAAAAAEEbm9uZQ==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::CursorServiceChangeStatePayload',
        b64: 'BGZhY2UFYmxvY2sFbW91c2UAAAAFAAAAAAAAAAAAAAAAAAAAAQRub25l',
        routeToManager: false
    },
    { variant: 'Editor::Network::ServerStartServicesHandshakeRequestPayload', b64: '', routeToManager: false },
    {
        variant: 'Editor::Network::FeatureFlagBulkSyncPayload',
        b64: 'AhZlZGl0b3IuZGVkaWNhdGVkU2VydmVyAQEGc2VydmVyBm5hdGl2ZUVEZWRpY2F0ZWQgU2VydmVyOiB0aGUgZWRpdG9yIHNlc3Npb24gaXMgaG9zdGVkIGJ5IGEgZGVkaWNhdGVkIHNlcnZlci4BFGVkaXRvci5leHBvcnRFbmFibGVkAAAGc2VydmVyBm5hdGl2ZUdFZGl0b3IgZXhwb3J0OiBjb25maWd1cmVkIGJ5IGVkaXRvci1lbmFibGUtZXhwb3J0IGluIHNlcnZlci5wcm9wZXJ0aWVzLgE=',
        routeToManager: false
    },
    { variant: 'Editor::Network::BlockPaletteStartHandshakeResponsePayload', b64: '', routeToManager: false },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'ACFJbml0aWFsaXppbmcgQ29yZUVkaXRvciBleHRlbnNpb24ABWRlYnVnBnBsYXllcgIJRXh0ZW5zaW9uCkNvcmVFZGl0b3IHbWVzc2FnZQA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'C0FjdGlvbjpEYXRhBmNyZWF0ZQECMAoBFWVkaXRvcjpjdXN0b21NZXNoVG9vbAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'C0FjdGlvbjpEYXRhBmNyZWF0ZQECMAoBGmVkaXRvcjpjdXN0b21EaW1lbnNpb25Ub29sAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'C0FjdGlvbjpEYXRhBmNyZWF0ZQECMAoBGmVkaXRvcjpiaW9tZUFzc2lnbm1lbnRUb29sAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'C0FjdGlvbjpEYXRhBmNyZWF0ZQECMAoBEmVkaXRvcjphbm5vdGF0aW9ucwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'C0FjdGlvbjpEYXRhBmNyZWF0ZQECMAoBEmVkaXRvcjpjb250cm9sSGVscAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'C0FjdGlvbjpEYXRhBmNyZWF0ZQECMAoBJmVkaXRvcjp0b29sOnByZWZhYkxheW91dEluc3RhbmNlRWRpdG9yAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'C0FjdGlvbjpEYXRhBmNyZWF0ZQECMAoBE2VkaXRvcjpwcmVmYWJMYXlvdXQAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'C0FjdGlvbjpEYXRhBmNyZWF0ZQECMAoBEmVkaXRvcjpndWlkZVBsYW5lcwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E01vZGFsVG9vbDpTb3J0T3JkZXIGdXBkYXRlAf0EWyJlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbiIsImVkaXRvcjptb2RhbFRvb2w6YnJ1c2hQYWludGVyIiwiZWRpdG9yOm1vZGFsVG9vbDpwZW5jaWwiLCJlZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldyIsImVkaXRvcjptb2RhbFRvb2w6bGluZSIsImVkaXRvcjptb2RhbFRvb2w6cnVsZXIiLCJlZGl0b3I6dG9vbDpwcmVmYWJMYXlvdXRFZGl0b3IiLCJlZGl0b3I6dG9vbDpwcmVmYWJMYXlvdXRJbnN0YW5jZUVkaXRvciIsImVkaXRvcjptb2RhbFRvb2w6c21hcnRGaWxsIiwiZWRpdG9yOlRlcnJhaW4iLCJlZGl0b3I6bW9kYWxUb29sOmV4dHJ1ZGUiLCJlZGl0b3I6bW9kYWxUb29sOnJlcGVhdGVyIiwiZWRpdG9yOm1vZGFsVG9vbDpzdW1tb24iLCJlZGl0b3I6RW50aXR5SW5zcGVjdG9yIiwiZWRpdG9yOm1vZGFsVG9vbDpXb3JrYmVuY2giLCJlZGl0b3JDb3JlOmZhcm1Ub29sIiwiZWRpdG9yOm1vZGFsVG9vbDpibG9ja0luc3BlY3RvciIsImVkaXRvcjptb2RhbFRvb2w6Zmxvb2QiLCJlZGl0b3I6bW9kYWxUb29sOnNjYWxlVG9vbCIsIkNpbmVtYXRpYyBUb29sIiwiZWRpdG9yOm1vZGFsVG9vbDpzaGFwZSIsImVkaXRvcjpjdXN0b21NZXNoVG9vbCJdCgEObWluZWNyYWZ0OmNvcmUAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'D2VkaXRvcjptb3ZlbWVudDFyZXNvdXJjZVBhY2suZWRpdG9yLmNvcmUuYmluZGluZ0NhdGVnb3J5Lm1vdmVtZW50AQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'DWVkaXRvcjpjYW1lcmEvcmVzb3VyY2VQYWNrLmVkaXRvci5jb3JlLmJpbmRpbmdDYXRlZ29yeS5jYW1lcmECAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'CmVkaXRvcjpmbHkscmVzb3VyY2VQYWNrLmVkaXRvci5jb3JlLmJpbmRpbmdDYXRlZ29yeS5mbHkDAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'EGVkaXRvcjp3b3JrYmVuY2gycmVzb3VyY2VQYWNrLmVkaXRvci5jb3JlLmJpbmRpbmdDYXRlZ29yeS53b3JrYmVuY2gEAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'FWVkaXRvcjp0b29sQWN0aXZhdGlvbjdyZXNvdXJjZVBhY2suZWRpdG9yLmNvcmUuYmluZGluZ0NhdGVnb3J5LnRvb2xBY3RpdmF0aW9uBQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'EWVkaXRvcjp0b29sUGFuZWxzM3Jlc291cmNlUGFjay5lZGl0b3IuY29yZS5iaW5kaW5nQ2F0ZWdvcnkudG9vbFBhbmVscwYAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'DGVkaXRvcjpwYXN0ZS5yZXNvdXJjZVBhY2suZWRpdG9yLmNvcmUuYmluZGluZ0NhdGVnb3J5LnBhc3RlBwAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'FWVkaXRvcjpjdXJzb3JNb3ZlbWVudDdyZXNvdXJjZVBhY2suZWRpdG9yLmNvcmUuYmluZGluZ0NhdGVnb3J5LmN1cnNvck1vdmVtZW50CAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'FGVkaXRvcjptYWtlU2VsZWN0aW9uNnJlc291cmNlUGFjay5lZGl0b3IuY29yZS5iaW5kaW5nQ2F0ZWdvcnkubWFrZVNlbGVjdGlvbgkAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'FGVkaXRvcjptb3ZlU2VsZWN0aW9uNnJlc291cmNlUGFjay5lZGl0b3IuY29yZS5iaW5kaW5nQ2F0ZWdvcnkubW92ZVNlbGVjdGlvbgoAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'FGVkaXRvcjpzaXplU2VsZWN0aW9uNnJlc291cmNlUGFjay5lZGl0b3IuY29yZS5iaW5kaW5nQ2F0ZWdvcnkuc2l6ZVNlbGVjdGlvbgsAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'H2VkaXRvcjpwYXN0ZVByZXZpZXdNYW5pcHVsYXRpb25BcmVzb3VyY2VQYWNrLmVkaXRvci5jb3JlLmJpbmRpbmdDYXRlZ29yeS5wYXN0ZVByZXZpZXdNYW5pcHVsYXRpb24MAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'EWVkaXRvcjpvcGVyYXRpb25zM3Jlc291cmNlUGFjay5lZGl0b3IuY29yZS5iaW5kaW5nQ2F0ZWdvcnkub3BlcmF0aW9ucw0AAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'DGVkaXRvcjptb2Rlcy5yZXNvdXJjZVBhY2suZWRpdG9yLmNvcmUuYmluZGluZ0NhdGVnb3J5Lm1vZGVzDgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'DWVkaXRvcjpvZmZzZXQvcmVzb3VyY2VQYWNrLmVkaXRvci5jb3JlLmJpbmRpbmdDYXRlZ29yeS5vZmZzZXQPAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'DGVkaXRvcjpudWRnZS5yZXNvdXJjZVBhY2suZWRpdG9yLmNvcmUuYmluZGluZ0NhdGVnb3J5Lm51ZGdlEAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'EmVkaXRvcjp0cmltQWN0aW9uczRyZXNvdXJjZVBhY2suZWRpdG9yLmNvcmUuYmluZGluZ0NhdGVnb3J5LnRyaW1BY3Rpb25zEQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'C2VkaXRvcjptb3ZlLXJlc291cmNlUGFjay5lZGl0b3IuY29yZS5iaW5kaW5nQ2F0ZWdvcnkubW92ZRIAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'DWVkaXRvcjp3aWRnZXQvcmVzb3VyY2VQYWNrLmVkaXRvci5jb3JlLmJpbmRpbmdDYXRlZ29yeS53aWRnZXQTAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'DmVkaXRvcjpnZW5lcmFsMHJlc291cmNlUGFjay5lZGl0b3IuY29yZS5iaW5kaW5nQ2F0ZWdvcnkuZ2VuZXJhbBQAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::BindingCategoryRegisterPayload',
        b64: 'DWVkaXRvcjpob3RiYXIvcmVzb3VyY2VQYWNrLmVkaXRvci5jb3JlLmJpbmRpbmdDYXRlZ29yeS5ob3RiYXIVAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZSZlZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnNob3dHYW1lTWVudVEAAAAEAAAABXByZXNzAQEkNzA3Y2YzMDgtYjM0OC1jYjM0LTJiYjktNzFkYjhlZjliM2NhATZyZXNvdXJjZVBhY2suZWRpdG9yLmNvcmUua2V5QmluZGluZy5zaG93R2FtZU1lbnUudGl0bGUBOHJlc291cmNlUGFjay5lZGl0b3IuY29yZS5rZXlCaW5kaW5nLnNob3dHYW1lTWVudS50b29sdGlwAQ5lZGl0b3I6Z2VuZXJhbAELAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZSZlZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnNob3dMb2dQYW5lbEgAAAAEAAAABXByZXNzAQEkOGQ0YTg5ZmYtNDU0YS04YzY5LTIyMmItNWNmY2FmOTkxN2YxATZyZXNvdXJjZVBhY2suZWRpdG9yLmNvcmUua2V5QmluZGluZy5zaG93TG9nUGFuZWwudGl0bGUBOHJlc291cmNlUGFjay5lZGl0b3IuY29yZS5rZXlCaW5kaW5nLnNob3dMb2dQYW5lbC50b29sdGlwAQ5lZGl0b3I6Z2VuZXJhbAENAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QF7ImVuYWJsZWQiOnRydWUsImlkIjoiZWRpdG9yOm1lbnU6ZmlsZSIsImxhYmVsIjoicmVzb3VyY2VQYWNrLmVkaXRvci5tZW51QmFyLmZpbGUiLCJzb3J0SW5kZXgiOjAsInRvb2x0aXAiOiJyZXNvdXJjZVBhY2suZWRpdG9yLm1lbnVCYXIuZmlsZS50b29sdGlwIiwidmlzaWJsZSI6dHJ1ZX0KARBlZGl0b3I6bWVudTpmaWxlAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiMmJjYmM5OWQtZTM5Zi0zNDllLTAxNDMtYzI3OWJlYjI1Y2QzIiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiIxZDM2YzllMC1jNTUwLThhMDYtNGM3NC1hZjY0OTcxM2VlMTEiLCJsYWJlbCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci5maWxlLnNhdmVBbmRFeGl0IiwicGFyZW50SWQiOiJlZGl0b3I6bWVudTpmaWxlIiwic29ydEluZGV4IjoyMDAwMCwidG9vbHRpcCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci5maWxlLnNhdmVBbmRFeGl0LnRvb2x0aXAiLCJ2aXNpYmxlIjp0cnVlfQoBJDFkMzZjOWUwLWM1NTAtOGEwNi00Yzc0LWFmNjQ5NzEzZWUxMQAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiMmJjYmM5OWQtZTM5Zi0zNDllLTAxNDMtYzI3OWJlYjI1Y2QzIiwiY29udHJvbElkIjoiMWQzNmM5ZTAtYzU1MC04YTA2LTRjNzQtYWY2NDk3MTNlZTExIn0KASQxZDM2YzllMC1jNTUwLThhMDYtNGM3NC1hZjY0OTcxM2VlMTEAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUBNnsiY2hpbGRyZW4iOlsiMWQzNmM5ZTAtYzU1MC04YTA2LTRjNzQtYWY2NDk3MTNlZTExIl19CgEQZWRpdG9yOm1lbnU6ZmlsZQAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiYWI4MmFmODYtMzgyYS1lZTA0LTM2YTItNzNiOWQ1YzU4OTU5IiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiIwZDNhZjZhYS01NWFhLWEwMWEtMTU5Mi02MDkwZjA4YWYwODciLCJsYWJlbCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci5maWxlLmtleWJvYXJkU2V0dGluZ3MiLCJwYXJlbnRJZCI6ImVkaXRvcjptZW51OmZpbGUiLCJzb3J0SW5kZXgiOjQsInRvb2x0aXAiOiJyZXNvdXJjZVBhY2suZWRpdG9yLm1lbnVCYXIuZmlsZS5rZXlib2FyZFNldHRpbmdzLnRvb2x0aXAiLCJ2aXNpYmxlIjp0cnVlfQoBJDBkM2FmNmFhLTU1YWEtYTAxYS0xNTkyLTYwOTBmMDhhZjA4NwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiYWI4MmFmODYtMzgyYS1lZTA0LTM2YTItNzNiOWQ1YzU4OTU5IiwiY29udHJvbElkIjoiMGQzYWY2YWEtNTVhYS1hMDFhLTE1OTItNjA5MGYwOGFmMDg3In0KASQwZDNhZjZhYS01NWFhLWEwMWEtMTU5Mi02MDkwZjA4YWYwODcAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUBXXsiY2hpbGRyZW4iOlsiMWQzNmM5ZTAtYzU1MC04YTA2LTRjNzQtYWY2NDk3MTNlZTExIiwiMGQzYWY2YWEtNTVhYS1hMDFhLTE1OTItNjA5MGYwOGFmMDg3Il19CgEQZWRpdG9yOm1lbnU6ZmlsZQAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QF7ImVuYWJsZWQiOnRydWUsImlkIjoiZWRpdG9yOm1lbnU6ZWRpdCIsImxhYmVsIjoicmVzb3VyY2VQYWNrLmVkaXRvci5tZW51QmFyLmVkaXQiLCJzb3J0SW5kZXgiOjAsInRvb2x0aXAiOiJyZXNvdXJjZVBhY2suZWRpdG9yLm1lbnVCYXIuZWRpdC50b29sdGlwIiwidmlzaWJsZSI6dHJ1ZX0KARBlZGl0b3I6bWVudTplZGl0AAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUBfXsiZW5hYmxlZCI6dHJ1ZSwiaWQiOiJlZGl0b3I6bWVudTpleHRlbnNpb25zIiwibGFiZWwiOiJyZXNvdXJjZVBhY2suZWRpdG9yLm1lbnVCYXIuZXh0ZW5zaW9ucyIsInNvcnRJbmRleCI6MCwidmlzaWJsZSI6dHJ1ZX0KARZlZGl0b3I6bWVudTpleHRlbnNpb25zAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QF7ImVuYWJsZWQiOnRydWUsImlkIjoiZWRpdG9yOm1lbnU6dmlldyIsImxhYmVsIjoicmVzb3VyY2VQYWNrLmVkaXRvci5tZW51QmFyLnZpZXciLCJzb3J0SW5kZXgiOjAsInRvb2x0aXAiOiJyZXNvdXJjZVBhY2suZWRpdG9yLm1lbnVCYXIudmlldy50b29sdGlwIiwidmlzaWJsZSI6dHJ1ZX0KARBlZGl0b3I6bWVudTp2aWV3AAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiNzA3Y2YzMDgtYjM0OC1jYjM0LTJiYjktNzFkYjhlZjliM2NhIiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiJiYTE1M2E1Yy00MzdlLWM5MDctNmUxMC1hZjA1NGYxMzY2NjEiLCJsYWJlbCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci5maWxlLnBhdXNlU2NyZWVuIiwicGFyZW50SWQiOiJlZGl0b3I6bWVudTp2aWV3Iiwic29ydEluZGV4IjowLCJ0b29sdGlwIjoicmVzb3VyY2VQYWNrLmVkaXRvci5tZW51QmFyLmZpbGUucGF1c2VTY3JlZW4udG9vbHRpcCIsInZpc2libGUiOnRydWV9CgEkYmExNTNhNWMtNDM3ZS1jOTA3LTZlMTAtYWYwNTRmMTM2NjYxAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiNzA3Y2YzMDgtYjM0OC1jYjM0LTJiYjktNzFkYjhlZjliM2NhIiwiY29udHJvbElkIjoiYmExNTNhNWMtNDM3ZS1jOTA3LTZlMTAtYWYwNTRmMTM2NjYxIn0KASRiYTE1M2E1Yy00MzdlLWM5MDctNmUxMC1hZjA1NGYxMzY2NjEAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUBNnsiY2hpbGRyZW4iOlsiYmExNTNhNWMtNDM3ZS1jOTA3LTZlMTAtYWYwNTRmMTM2NjYxIl19CgEQZWRpdG9yOm1lbnU6dmlldwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiOGQ0YTg5ZmYtNDU0YS04YzY5LTIyMmItNWNmY2FmOTkxN2YxIiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiJkYWNjZDYyMi05MTZmLTExYTMtMTQ0NC1mNmFkZTYxMDY0MDEiLCJsYWJlbCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci52aWV3LmxvZ2dpbmciLCJwYXJlbnRJZCI6ImVkaXRvcjptZW51OnZpZXciLCJzb3J0SW5kZXgiOjIsInRvb2x0aXAiOiJyZXNvdXJjZVBhY2suZWRpdG9yLm1lbnVCYXIudmlldy5sb2dnaW5nLnRvb2x0aXAiLCJ2aXNpYmxlIjp0cnVlfQoBJGRhY2NkNjIyLTkxNmYtMTFhMy0xNDQ0LWY2YWRlNjEwNjQwMQAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiOGQ0YTg5ZmYtNDU0YS04YzY5LTIyMmItNWNmY2FmOTkxN2YxIiwiY29udHJvbElkIjoiZGFjY2Q2MjItOTE2Zi0xMWEzLTE0NDQtZjZhZGU2MTA2NDAxIn0KASRkYWNjZDYyMi05MTZmLTExYTMtMTQ0NC1mNmFkZTYxMDY0MDEAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUBXXsiY2hpbGRyZW4iOlsiYmExNTNhNWMtNDM3ZS1jOTA3LTZlMTAtYWYwNTRmMTM2NjYxIiwiZGFjY2Q2MjItOTE2Zi0xMWEzLTE0NDQtZjZhZGU2MTA2NDAxIl19CgEQZWRpdG9yOm1lbnU6dmlldwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiOTA3NzQzYWItNjNjMi0wMGI2LWY0NmQtNjJhZGY4N2NmOGZkIiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiI1YWVhZDhlOC1mMGJmLWQwOWUtNDg0My1jYTRlYTIyOTlkODAiLCJsYWJlbCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci52aWV3LnN0cnVjdHVyZXMiLCJwYXJlbnRJZCI6ImVkaXRvcjptZW51OnZpZXciLCJzb3J0SW5kZXgiOjQsInRvb2x0aXAiOiJyZXNvdXJjZVBhY2suZWRpdG9yLm1lbnVCYXIudmlldy5zdHJ1Y3R1cmVzLnRvb2x0aXAiLCJ2aXNpYmxlIjp0cnVlfQoBJDVhZWFkOGU4LWYwYmYtZDA5ZS00ODQzLWNhNGVhMjI5OWQ4MAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiOTA3NzQzYWItNjNjMi0wMGI2LWY0NmQtNjJhZGY4N2NmOGZkIiwiY29udHJvbElkIjoiNWFlYWQ4ZTgtZjBiZi1kMDllLTQ4NDMtY2E0ZWEyMjk5ZDgwIn0KASQ1YWVhZDhlOC1mMGJmLWQwOWUtNDg0My1jYTRlYTIyOTlkODAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUB/QF7ImNoaWxkcmVuIjpbImJhMTUzYTVjLTQzN2UtYzkwNy02ZTEwLWFmMDU0ZjEzNjY2MSIsImRhY2NkNjIyLTkxNmYtMTFhMy0xNDQ0LWY2YWRlNjEwNjQwMSIsIjVhZWFkOGU4LWYwYmYtZDA5ZS00ODQzLWNhNGVhMjI5OWQ4MCJdfQoBEGVkaXRvcjptZW51OnZpZXcAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QF7ImVuYWJsZWQiOnRydWUsImlkIjoiZWRpdG9yOm1lbnU6d29ybGRPcHRpb25zIiwibGFiZWwiOiJyZXNvdXJjZVBhY2suZWRpdG9yLm1lbnVCYXIud29ybGRPcHRpb25zIiwic29ydEluZGV4IjowLCJ0b29sdGlwIjoicmVzb3VyY2VQYWNrLmVkaXRvci5tZW51QmFyLndvcmxkT3B0aW9ucy50b29sdGlwIiwidmlzaWJsZSI6dHJ1ZX0KARhlZGl0b3I6bWVudTp3b3JsZE9wdGlvbnMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiOWRjZjQ5ZjktYzU4Yi0zNDA0LTQ1YjItYmFlNjZkY2UzYjg3IiwiY2hlY2tlZCI6dHJ1ZSwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiI4N2Y4N2E3ZS0wMDNmLWZhMzYtZTkxNC0zZmZhYzQyYTk3ZDYiLCJsYWJlbCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci53b3JsZE9wdGlvbnMucGF1c2UiLCJwYXJlbnRJZCI6ImVkaXRvcjptZW51OndvcmxkT3B0aW9ucyIsInNvcnRJbmRleCI6MCwidG9vbHRpcCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci53b3JsZE9wdGlvbnMucGF1c2UudG9vbHRpcCIsInZpc2libGUiOnRydWV9CgEkODdmODdhN2UtMDAzZi1mYTM2LWU5MTQtM2ZmYWM0MmE5N2Q2AAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiOWRjZjQ5ZjktYzU4Yi0zNDA0LTQ1YjItYmFlNjZkY2UzYjg3IiwiY29udHJvbElkIjoiODdmODdhN2UtMDAzZi1mYTM2LWU5MTQtM2ZmYWM0MmE5N2Q2In0KASQ4N2Y4N2E3ZS0wMDNmLWZhMzYtZTkxNC0zZmZhYzQyYTk3ZDYAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUBNnsiY2hpbGRyZW4iOlsiODdmODdhN2UtMDAzZi1mYTM2LWU5MTQtM2ZmYWM0MmE5N2Q2Il19CgEYZWRpdG9yOm1lbnU6d29ybGRPcHRpb25zAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QF7ImVuYWJsZWQiOnRydWUsImlkIjoiZWRpdG9yOm1lbnU6ZXhwZXJpbWVudGFsIiwibGFiZWwiOiJyZXNvdXJjZVBhY2suZWRpdG9yLm1lbnVCYXIuZXhwZXJpbWVudGFsIiwic29ydEluZGV4IjowLCJ2aXNpYmxlIjp0cnVlfQoBGGVkaXRvcjptZW51OmV4cGVyaW1lbnRhbAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QF7ImVuYWJsZWQiOnRydWUsImlkIjoiZWRpdG9yOm1lbnU6aGVscCIsImxhYmVsIjoicmVzb3VyY2VQYWNrLmVkaXRvci5tZW51QmFyLmhlbHAiLCJzb3J0SW5kZXgiOjEwMDAsInRvb2x0aXAiOiJyZXNvdXJjZVBhY2suZWRpdG9yLm1lbnVCYXIuaGVscC50b29sdGlwIiwidmlzaWJsZSI6dHJ1ZX0KARBlZGl0b3I6bWVudTpoZWxwAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiNDM2NGQ1MzQtZWI1My1kMGQxLTkyYjMtZjAxODMwZDAyZGRkIiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiIzZjI4YzlmZS1jNDBlLTZhOGEtOWY1MC05OWY4ZWQwMTY2YmYiLCJsYWJlbCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci5oZWxwLnR1dG9yaWFsIiwicGFyZW50SWQiOiJlZGl0b3I6bWVudTpoZWxwIiwic29ydEluZGV4IjoxLCJ0b29sdGlwIjoicmVzb3VyY2VQYWNrLmVkaXRvci5tZW51QmFyLmhlbHAudHV0b3JpYWwudG9vbHRpcCIsInZpc2libGUiOnRydWV9CgEkM2YyOGM5ZmUtYzQwZS02YThhLTlmNTAtOTlmOGVkMDE2NmJmAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiNDM2NGQ1MzQtZWI1My1kMGQxLTkyYjMtZjAxODMwZDAyZGRkIiwiY29udHJvbElkIjoiM2YyOGM5ZmUtYzQwZS02YThhLTlmNTAtOTlmOGVkMDE2NmJmIn0KASQzZjI4YzlmZS1jNDBlLTZhOGEtOWY1MC05OWY4ZWQwMTY2YmYAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUBNnsiY2hpbGRyZW4iOlsiM2YyOGM5ZmUtYzQwZS02YThhLTlmNTAtOTlmOGVkMDE2NmJmIl19CgEQZWRpdG9yOm1lbnU6aGVscAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiNzQ3MDYwOTctZjkzZC0xZjhiLTFhZDUtNTAyZWZkMzk2ODdmIiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiI0ODY1Njc4ZS0zYjYxLWZlNzktNTMxYi0zNzI4NTFjZDIyYjIiLCJsYWJlbCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci5oZWxwLnVwZGF0ZUluZm8udGl0bGUiLCJwYXJlbnRJZCI6ImVkaXRvcjptZW51OmhlbHAiLCJzb3J0SW5kZXgiOjIsInRvb2x0aXAiOiJyZXNvdXJjZVBhY2suZWRpdG9yLm1lbnVCYXIuaGVscC51cGRhdGVJbmZvLnRvb2x0aXAiLCJ2aXNpYmxlIjp0cnVlfQoBJDQ4NjU2NzhlLTNiNjEtZmU3OS01MzFiLTM3Mjg1MWNkMjJiMgAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiNzQ3MDYwOTctZjkzZC0xZjhiLTFhZDUtNTAyZWZkMzk2ODdmIiwiY29udHJvbElkIjoiNDg2NTY3OGUtM2I2MS1mZTc5LTUzMWItMzcyODUxY2QyMmIyIn0KASQ0ODY1Njc4ZS0zYjYxLWZlNzktNTMxYi0zNzI4NTFjZDIyYjIAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUBXXsiY2hpbGRyZW4iOlsiM2YyOGM5ZmUtYzQwZS02YThhLTlmNTAtOTlmOGVkMDE2NmJmIiwiNDg2NTY3OGUtM2I2MS1mZTc5LTUzMWItMzcyODUxY2QyMmIyIl19CgEQZWRpdG9yOm1lbnU6aGVscAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiMzVkZGMyNzQtYjc0Yy01NWRlLTYyZTAtYzgxNGYyMWY5OTMzIiwiZW5hYmxlZCI6dHJ1ZSwiaWNvbiI6ImV4dGVybmFsTGlua0ljb24iLCJpZCI6ImYzNzZiZGRmLWY2MDUtNDQxMy1jYTZhLTQ5ZWVmZjVhNTMyZCIsImxhYmVsIjoicmVzb3VyY2VQYWNrLmVkaXRvci5tZW51QmFyLmhlbHAuZG9jdW1lbnRhdGlvbiIsInBhcmVudElkIjoiZWRpdG9yOm1lbnU6aGVscCIsInNvcnRJbmRleCI6MywidG9vbHRpcCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci5oZWxwLmRvY3VtZW50YXRpb24udG9vbHRpcCIsInZpc2libGUiOnRydWV9CgEkZjM3NmJkZGYtZjYwNS00NDEzLWNhNmEtNDllZWZmNWE1MzJkAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiMzVkZGMyNzQtYjc0Yy01NWRlLTYyZTAtYzgxNGYyMWY5OTMzIiwiY29udHJvbElkIjoiZjM3NmJkZGYtZjYwNS00NDEzLWNhNmEtNDllZWZmNWE1MzJkIn0KASRmMzc2YmRkZi1mNjA1LTQ0MTMtY2E2YS00OWVlZmY1YTUzMmQAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUB/QF7ImNoaWxkcmVuIjpbIjNmMjhjOWZlLWM0MGUtNmE4YS05ZjUwLTk5ZjhlZDAxNjZiZiIsIjQ4NjU2NzhlLTNiNjEtZmU3OS01MzFiLTM3Mjg1MWNkMjJiMiIsImYzNzZiZGRmLWY2MDUtNDQxMy1jYTZhLTQ5ZWVmZjVhNTMyZCJdfQoBEGVkaXRvcjptZW51OmhlbHAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiMDk0MzIwZWUtYjU3Ny00MGIxLTFjMzktYTI1MGNhNmZmZTRhIiwiZW5hYmxlZCI6dHJ1ZSwiaWNvbiI6ImV4dGVybmFsTGlua0ljb24iLCJpZCI6ImVjOThmYWJhLWUwOTctMDhjNS1hYjRkLWI5NTc4Y2ZmOTA5NiIsImxhYmVsIjoicmVzb3VyY2VQYWNrLmVkaXRvci5tZW51QmFyLmhlbHAuZmVlZGJhY2siLCJwYXJlbnRJZCI6ImVkaXRvcjptZW51OmhlbHAiLCJzb3J0SW5kZXgiOjQsInRvb2x0aXAiOiJyZXNvdXJjZVBhY2suZWRpdG9yLm1lbnVCYXIuaGVscC5mZWVkYmFjay50b29sdGlwIiwidmlzaWJsZSI6dHJ1ZX0KASRlYzk4ZmFiYS1lMDk3LTA4YzUtYWI0ZC1iOTU3OGNmZjkwOTYAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiMDk0MzIwZWUtYjU3Ny00MGIxLTFjMzktYTI1MGNhNmZmZTRhIiwiY29udHJvbElkIjoiZWM5OGZhYmEtZTA5Ny0wOGM1LWFiNGQtYjk1NzhjZmY5MDk2In0KASRlYzk4ZmFiYS1lMDk3LTA4YzUtYWI0ZC1iOTU3OGNmZjkwOTYAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUB/QF7ImNoaWxkcmVuIjpbIjNmMjhjOWZlLWM0MGUtNmE4YS05ZjUwLTk5ZjhlZDAxNjZiZiIsIjQ4NjU2NzhlLTNiNjEtZmU3OS01MzFiLTM3Mjg1MWNkMjJiMiIsImYzNzZiZGRmLWY2MDUtNDQxMy1jYTZhLTQ5ZWVmZjVhNTMyZCIsImVjOThmYWJhLWUwOTctMDhjNS1hYjRkLWI5NTc4Y2ZmOTA5NiJdfQoBEGVkaXRvcjptZW51OmhlbHAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiZGU0NjE3OTUtOTY0My04NmU3LWFmMTgtMDAxOTdmZDdjYzEwIiwiZW5hYmxlZCI6dHJ1ZSwiaWNvbiI6ImV4dGVybmFsTGlua0ljb24iLCJpZCI6IjBmNDJiNjgwLTU0ZjItNTQ2Ny05ZTVmLTNhYjE4Zjc3ZDhjZCIsImxhYmVsIjoicmVzb3VyY2VQYWNrLmVkaXRvci5tZW51QmFyLmhlbHAuc2FtcGxlcyIsInBhcmVudElkIjoiZWRpdG9yOm1lbnU6aGVscCIsInNvcnRJbmRleCI6NSwidG9vbHRpcCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci5oZWxwLnNhbXBsZXMudG9vbHRpcCIsInZpc2libGUiOnRydWV9CgEkMGY0MmI2ODAtNTRmMi01NDY3LTllNWYtM2FiMThmNzdkOGNkAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiZGU0NjE3OTUtOTY0My04NmU3LWFmMTgtMDAxOTdmZDdjYzEwIiwiY29udHJvbElkIjoiMGY0MmI2ODAtNTRmMi01NDY3LTllNWYtM2FiMThmNzdkOGNkIn0KASQwZjQyYjY4MC01NGYyLTU0NjctOWU1Zi0zYWIxOGY3N2Q4Y2QAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUB/QF7ImNoaWxkcmVuIjpbIjNmMjhjOWZlLWM0MGUtNmE4YS05ZjUwLTk5ZjhlZDAxNjZiZiIsIjQ4NjU2NzhlLTNiNjEtZmU3OS01MzFiLTM3Mjg1MWNkMjJiMiIsImYzNzZiZGRmLWY2MDUtNDQxMy1jYTZhLTQ5ZWVmZjVhNTMyZCIsImVjOThmYWJhLWUwOTctMDhjNS1hYjRkLWI5NTc4Y2ZmOTA5NiIsIjBmNDJiNjgwLTU0ZjItNTQ2Ny05ZTVmLTNhYjE4Zjc3ZDhjZCJdfQoBEGVkaXRvcjptZW51OmhlbHAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZRtlZGl0b3I6Z2xvYmFsOnNob3dTaG9ydGN1dHNwAAAAAQAAAAVwcmVzcwEBJDUxNDljMGYyLWViNzQtMjExMy01ODU3LTNhMzcxMGI4ODhhNQEqcmVzb3VyY2VQYWNrLmVkaXRvci5jb250cm9sSGVscC5wYW5lbFRpdGxlAAERZWRpdG9yOnRvb2xQYW5lbHMBAQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DkFjdGlvbkJhcjpEYXRhBmNyZWF0ZQH9AnsiYWN0aW9uSWQiOiI1MTQ5YzBmMi1lYjc0LTIxMTMtNTg1Ny0zYTM3MTBiODg4YTUiLCJjYXRlZ29yeSI6IkNvcmUiLCJjb250ZW50QmFkZ2VJZCI6ImVkaXRvcjpjb250cm9sSGVscCIsImVuYWJsZWQiOnRydWUsImljb24iOiJjb250cm9sSGVscEljb24iLCJpZCI6ImVkaXRvcjpjb250cm9sSGVscCIsImxhYmVsIjoicmVzb3VyY2VQYWNrLmVkaXRvci5jb250cm9sSGVscC5wYW5lbFRpdGxlIiwidG9vbHRpcERlc2NyaXB0aW9uIjoicmVzb3VyY2VQYWNrLmVkaXRvci5jb250cm9sSGVscC50b29sdGlwIiwidG9vbHRpcFRpdGxlIjoicmVzb3VyY2VQYWNrLmVkaXRvci5jb250cm9sSGVscC5wYW5lbFRpdGxlIiwidmlzaWJsZSI6dHJ1ZX0KARJlZGl0b3I6Y29udHJvbEhlbHAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAVV7ImFjdGlvbklkIjoiNTE0OWMwZjItZWI3NC0yMTEzLTU4NTctM2EzNzEwYjg4OGE1IiwiY29udHJvbElkIjoiZWRpdG9yOmNvbnRyb2xIZWxwIn0KARJlZGl0b3I6Y29udHJvbEhlbHAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiNTE0OWMwZjItZWI3NC0yMTEzLTU4NTctM2EzNzEwYjg4OGE1IiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiIxOGZhN2Y4Ni0wZDYxLWUwMWQtMmIyOC0wMTg1NDE3ZGE3YjMiLCJsYWJlbCI6InJlc291cmNlUGFjay5lZGl0b3IuY29udHJvbEhlbHAucGFuZWxUaXRsZSIsInBhcmVudElkIjoiZWRpdG9yOm1lbnU6aGVscCIsInNvcnRJbmRleCI6MCwidG9vbHRpcCI6InJlc291cmNlUGFjay5lZGl0b3IuY29udHJvbEhlbHAudG9vbHRpcCIsInZpc2libGUiOnRydWV9CgEkMThmYTdmODYtMGQ2MS1lMDFkLTJiMjgtMDE4NTQxN2RhN2IzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiNTE0OWMwZjItZWI3NC0yMTEzLTU4NTctM2EzNzEwYjg4OGE1IiwiY29udHJvbElkIjoiMThmYTdmODYtMGQ2MS1lMDFkLTJiMjgtMDE4NTQxN2RhN2IzIn0KASQxOGZhN2Y4Ni0wZDYxLWUwMWQtMmIyOC0wMTg1NDE3ZGE3YjMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUB/QF7ImNoaWxkcmVuIjpbIjNmMjhjOWZlLWM0MGUtNmE4YS05ZjUwLTk5ZjhlZDAxNjZiZiIsIjQ4NjU2NzhlLTNiNjEtZmU3OS01MzFiLTM3Mjg1MWNkMjJiMiIsImYzNzZiZGRmLWY2MDUtNDQxMy1jYTZhLTQ5ZWVmZjVhNTMyZCIsImVjOThmYWJhLWUwOTctMDhjNS1hYjRkLWI5NTc4Y2ZmOTA5NiIsIjBmNDJiNjgwLTU0ZjItNTQ2Ny05ZTVmLTNhYjE4Zjc3ZDhjZCIsIjE4ZmE3Zjg2LTBkNjEtZTAxZC0yYjI4LTAxODU0MTdkYTdiMyJdfQoBEGVkaXRvcjptZW51OmhlbHAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'AB1ObyBzdG9yZWQgdHJpbSBzZXR0aW5ncyBmb3VuZAAEaW5mbwZwbGF5ZXICCUV4dGVuc2lvbgpDb3JlRWRpdG9yB21lc3NhZ2UA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::WidgetCreateGroupPayload',
        b64: 'BG5vbmUAASRlYzEzYzAzZC0yMWI2LTQ1NDktODlkZi0xMDU3ODQzYjE3MGIkY2YxZGY5YzItMWUwZS00NzU0LWJhOTYtZTJlZWJmOGM2NGY3AA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZSdlZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOmZpbGxTZWxlY3Rpb25GAAAABAAAAAVwcmVzcwEBJDhkMWQxZGMwLTdjMjYtNjZmNy1jYmZiLWU0MjQ4YzBiZDE0MQE3cmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcuZmlsbC50aXRsZQE5cmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcuZmlsbC50b29sdGlwAQ5lZGl0b3I6Z2VuZXJhbAEHAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'Dk1vZGFsVG9vbDpEYXRhBmNyZWF0ZQH9A3siYWN0aW9uSWQiOiI2NTk3MGQ2Yy1iNGNiLWZhOTEtOWVhYy1kMjNhZjU2NGIxOTAiLCJlbmFibGVkIjp0cnVlLCJpY29uIjoicGFjazovL3RleHR1cmVzL2VkaXRvci9tYXJxdWVlLnBuZz9maWx0ZXJpbmc9cG9pbnQiLCJpZCI6ImVkaXRvcjptb2RhbFRvb2w6c2VsZWN0aW9uIiwiaW5wdXRDb250ZXh0SWQiOiJtb2RhbFRvb2xDb250ZXh0SWQ6ZWRpdG9yOm1vZGFsVG9vbDpzZWxlY3Rpb24iLCJ0aXRsZSI6InJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC50b29sUmFpbC50aXRsZSIsInRvb2xHcm91cElkIjoibWluZWNyYWZ0OmNvcmUiLCJ0b29sdGlwIjp7ImRlc2NyaXB0aW9uIjoicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnRvb2xSYWlsLmRlc2NyaXB0aW9uIiwiaW1hZ2UiOiJwYWNrOi8vdGV4dHVyZXMvZWRpdG9yL1NlbGVjdGlvbi5naWYifSwidmlzaWJsZSI6dHJ1ZX0KARplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbgAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAV17ImFjdGlvbklkIjoiNjU5NzBkNmMtYjRjYi1mYTkxLTllYWMtZDIzYWY1NjRiMTkwIiwiY29udHJvbElkIjoiZWRpdG9yOm1vZGFsVG9vbDpzZWxlY3Rpb24ifQoBGmVkaXRvcjptb2RhbFRvb2w6c2VsZWN0aW9uAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::PersistenceRequestGroupPayload',
        b64: 'JDc5MDA0YTYyLWFkYjYtNDk2ZS1iZmM1LWQ3NTAwZjM2MTMxMiNlZGl0b3I6aGlnaFByaW9yaXR5RmlsbENvbmZpcm1hdGlvbg1jbGllbnRwcm9qZWN0AQAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'Dk1vZGFsVG9vbDpEYXRhBnVwZGF0ZQEnImNhMjM5NThjLWQyNGEtZGVjMC1hNDg2LTFmYjQwZjFmOTA0OCIKARplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbgABBnBhbmVJZA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::WidgetCreateGroupPayload',
        b64: 'BG5vbmUAASRlYzEzYzAzZC0yMWI2LTQ1NDktODlkZi0xMDU3ODQzYjE3MGIkNWY1NWY4NTUtODg4OC00OWViLWE2MmMtNjIyNmI5MTdkZjkxAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::WidgetCreateWidgetPayload',
        b64: 'AAAAAAAAAAAAAAAAAAD9/f0+/f39Pv39/T79/f0+AQAAAP39/f0AAP39/f39/f39/UsAAP1D/f39SwRub25lJGVjMTNjMDNkLTIxYjYtNDU0OS04OWRmLTEwNTc4NDNiMTcwYiQ1ZjU1Zjg1NS04ODg4LTQ5ZWItYTYyYy02MjI2YjkxN2RmOTEBJGEwN2NmYzBkLTI4ZjUtNDU5ZS1iMWQ4LTU2OWFlODRmMmYwZQ==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::WidgetAddGizmoComponentPayload',
        b64: 'AQEBAQZzY3JlZW4ABG5vbmUAAAAAAAAAAAAAAAAAJDM3MjE3ODA0LThkMzQtNDkzZC04YmVlLTAzY2MxZjU3MTEyMAVnaXptbwAAAAAAAAAAAAAAAAEAJGVjMTNjMDNkLTIxYjYtNDU0OS04OWRmLTEwNTc4NDNiMTcwYiQ1ZjU1Zjg1NS04ODg4LTQ5ZWItYTYyYy02MjI2YjkxN2RmOTEBJGEwN2NmYzBkLTI4ZjUtNDU5ZS1iMWQ4LTU2OWFlODRmMmYwZQ==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbillZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6dHJpbVZvbHVtZQAAAAAAAAAABXByZXNzAQEkZmIwODI0MmItZDg1OC0yNzMzLWM3NTAtNDg2YzAzYmNjODQ2AT1yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy50cmltVm9sdW1lLnRpdGxlAT9yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy50cmltVm9sdW1lLnRvb2x0aXABEmVkaXRvcjp0cmltQWN0aW9ucwEDAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbixlZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6dHJpbVJlbW92ZUFpcgAAAAAAAAAABXByZXNzAQEkZTVmYzcwY2QtYTAyOC0yMDRkLWI5YjYtNmQ2NWRlZGQyY2RlAUByZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy50cmltUmVtb3ZlQWlyLnRpdGxlAUJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy50cmltUmVtb3ZlQWlyLnRvb2x0aXABEmVkaXRvcjp0cmltQWN0aW9ucwEAAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbillZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6c2hyaW5rV3JhcAAAAAAAAAAABXByZXNzAQEkYmFiMWExZTYtOTI4Yi00YmVhLWJhYWYtN2ZhNDk5YWUxYTNkAT1yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5zaHJpbmtXcmFwLnRpdGxlAT9yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5zaHJpbmtXcmFwLnRvb2x0aXABEmVkaXRvcjp0cmltQWN0aW9ucwECAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbillZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6dHJpbUhvbGxvdwAAAAAAAAAABXByZXNzAQEkYmM1Zjg4ZDQtNzc1NS00ODMyLWZkODYtODU1ODQzMGQ0OGI5AT1yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy50cmltSG9sbG93LnRpdGxlAT9yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy50cmltSG9sbG93LnRvb2x0aXABEmVkaXRvcjp0cmltQWN0aW9ucwEBAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'ABpObyBzdG9yZWQgYmxvY2sgbWFzayBmb3VuZAAEaW5mbwZwbGF5ZXICCUV4dGVuc2lvbgpDb3JlRWRpdG9yB21lc3NhZ2UA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'ABpObyBzdG9yZWQgYmxvY2sgbWFzayBmb3VuZAAEaW5mbwZwbGF5ZXICCUV4dGVuc2lvbgpDb3JlRWRpdG9yB21lc3NhZ2UA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'ACFCbG9ja01hc2tDb250cm9sOjphY3RpdmF0ZUNvbnRyb2wABWRlYnVnBnBsYXllcgIJRXh0ZW5zaW9uCkNvcmVFZGl0b3IHbWVzc2FnZQA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'AB1CbG9ja01hc2tDb250cm9sOjpjb25zdHJ1Y3RVSQAFZGVidWcGcGxheWVyAglFeHRlbnNpb24KQ29yZUVkaXRvcgdtZXNzYWdlAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbkhlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckZvcndhcmQmAAAAAQAAAAVwcmVzcwEBJDI1ZTA5NzBkLTE2NTktMmE0Zi0xZDM1LWM5NjVhNTU4MmE4NgFIcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JGb3J3YXJkLnRpdGxlAUpyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckZvcndhcmQudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQEAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbkVlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckJhY2soAAAAAQAAAAVwcmVzcwEBJDFiZGMxMmJhLWZjNzMtNzY4Yi0wNWJhLWFkMWI4YTA0OGY4YQFFcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JCYWNrLnRpdGxlAUdyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckJhY2sudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQIAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbkVlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckxlZnQlAAAAAQAAAAVwcmVzcwEBJGUwYmI0NDA5LWY2MGQtMTNmMS04OTY5LTJiNGFiMTNlOGQ3ZgFFcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JMZWZ0LnRpdGxlAUdyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckxlZnQudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQMAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbkZlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvclJpZ2h0JwAAAAEAAAAFcHJlc3MBASQwN2E2ZWYwYy1mOWI1LWYzMjAtNjI2MS03NTU4MTFkNzk0YTQBRnJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yUmlnaHQudGl0bGUBSHJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yUmlnaHQudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQQAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbkNlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvclVwIQAAAAEAAAAFcHJlc3MBASQ2NmRkZDY5OS1mOTZjLTE1ODAtM2M2MC03Yzc3MzgxNGNhNmIBQ3Jlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yVXAudGl0bGUBRXJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yVXAudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQUAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbkVlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckRvd24iAAAAAQAAAAVwcmVzcwEBJDNmM2EyMzAxLWRlMWQtYjMyYS1lYWIzLWE5NWUzZGM2OTFjOAFFcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JEb3duLnRpdGxlAUdyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckRvd24udG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQYAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbkplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6dG9nZ2xlTW91c2VUcmFja2luZ1QAAAABAAAABXByZXNzAQEkNGM0NzQ2M2ItMTIxZi1jM2QyLWRjODAtZTg1NDU3MmMxNmI5AUpyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcudG9nZ2xlTW91c2VUcmFja2luZy50aXRsZQFMcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLnRvZ2dsZU1vdXNlVHJhY2tpbmcudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQcAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MouseBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbiQ2MTYwYzQzYS0xZWNmLTJlNmMtNTZmNC1jNjhmYTdhMGMwNzgFd2hlZWw=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbkxlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6dG9nZ2xlQmxvY2tUYXJnZXRNb2RlQgAAAAEAAAAFcHJlc3MBASRhNTEyMjJhNy05YjdhLTM3MzItYjNlYi02YjJmZDg4NThlNGIBTHJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy50b2dnbGVCbG9ja1RhcmdldE1vZGUudGl0bGUBTnJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy50b2dnbGVCbG9ja1RhcmdldE1vZGUudG9vbHRpcAEMZWRpdG9yOm1vZGVzAQIAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'ABpObyBzdG9yZWQgYmxvY2sgbWFzayBmb3VuZAAEaW5mbwZwbGF5ZXICCUV4dGVuc2lvbgpDb3JlRWRpdG9yB21lc3NhZ2UA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'ABpObyBzdG9yZWQgYmxvY2sgbWFzayBmb3VuZAAEaW5mbwZwbGF5ZXICCUV4dGVuc2lvbgpDb3JlRWRpdG9yB21lc3NhZ2UA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbkRlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRVcCEAAAAMAAAABXByZXNzAQEkYWM3ZWI0YmYtNmQ0Yy04N2YxLThjOTUtNTI2MmZlZjRhNWRmAURyZXNvdXJjZVBhY2suZWRpdG9yLkJydXNoUGFpbnRDb250cm9sLmtleWJpbmRpbmcubnVkZ2VPZmZzZXRVcC50aXRsZQFGcmVzb3VyY2VQYWNrLmVkaXRvci5CcnVzaFBhaW50Q29udHJvbC5rZXliaW5kaW5nLm51ZGdlT2Zmc2V0VXAudG9vbHRpcAENZWRpdG9yOm9mZnNldAEEAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbkZlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXREb3duIgAAAAwAAAAFcHJlc3MBASQ5NjRkMGRlMi03ZmVkLWVlYWQtODIxMi1lN2NkMTAzZGQ1YTIBRnJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldERvd24udGl0bGUBSHJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldERvd24udG9vbHRpcAENZWRpdG9yOm9mZnNldAEFAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbkllZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRGb3J3YXJkJgAAAAwAAAAFcHJlc3MBASQyY2ZhMzA3MS1jN2ZhLTRmMDAtMGM1MC0wNmFkYmEzY2NjODUBSXJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEZvcndhcmQudGl0bGUBS3Jlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEZvcndhcmQudG9vbHRpcAENZWRpdG9yOm9mZnNldAEAAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbkZlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRCYWNrKAAAAAwAAAAFcHJlc3MBASRkYzg0Y2M1Yy1iZGIyLTJjMTYtYzhiOC03MmQ4N2Q0ZmVkOTEBRnJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEJhY2sudGl0bGUBSHJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEJhY2sudG9vbHRpcAENZWRpdG9yOm9mZnNldAEBAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbkZlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRMZWZ0JQAAAAwAAAAFcHJlc3MBASQ4YWM0NjVkMy02MDYxLTQwNTMtMWUyNC1mN2Y1ZTdiM2MxYTYBRnJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldExlZnQudGl0bGUBSHJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldExlZnQudG9vbHRpcAENZWRpdG9yOm9mZnNldAECAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbkdlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRSaWdodCcAAAAMAAAABXByZXNzAQEkM2M0ZWYzZjMtMTNlOC1kYjFmLWUxNjItNGI2YjcyZGY1OWYyAUdyZXNvdXJjZVBhY2suZWRpdG9yLkJydXNoUGFpbnRDb250cm9sLmtleWJpbmRpbmcubnVkZ2VPZmZzZXRSaWdodC50aXRsZQFJcmVzb3VyY2VQYWNrLmVkaXRvci5CcnVzaFBhaW50Q29udHJvbC5rZXliaW5kaW5nLm51ZGdlT2Zmc2V0UmlnaHQudG9vbHRpcAENZWRpdG9yOm9mZnNldAEDAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbj9lZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bWFza01hc2tNAAAAAQAAAAVwcmVzcwEBJDVmZmYxNWM4LWVlYzgtZjU3OC1hMzM5LTk4YThjNDMwZjllZQE/cmVzb3VyY2VQYWNrLmVkaXRvci5CcnVzaFBhaW50Q29udHJvbC5rZXliaW5kaW5nLm1hc2tNYXNrLnRpdGxlAUFyZXNvdXJjZVBhY2suZWRpdG9yLkJydXNoUGFpbnRDb250cm9sLmtleWJpbmRpbmcubWFza01hc2sudG9vbHRpcAEMZWRpdG9yOm1vZGVzAQMAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MouseBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbiQ2ODU1Mjg3YS01YTI1LTExZDItZTFiMS04MDU3ZmZiNDBjOWUGYnV0dG9u',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MouseBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbiRkMTI4NGY2NS04M2EyLWZkZDItNWZiZC1hMTliZjgzNjI1OTYEZHJhZw==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjNlZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6bW92ZVNlbGVjdGlvbkZvcndhcmQmAAAAAgAAAAVwcmVzcwEBJDkyYTI3MmQzLTZiNWEtN2JhNy0xYTI4LWE1OWIzZTY5YTljOQFHcmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcubW92ZVNlbGVjdGlvbkZvcndhcmQudGl0bGUBSXJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLm1vdmVTZWxlY3Rpb25Gb3J3YXJkLnRvb2x0aXABFGVkaXRvcjptb3ZlU2VsZWN0aW9uAQAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjBlZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6bW92ZVNlbGVjdGlvbkJhY2soAAAAAgAAAAVwcmVzcwEBJGQ5YTk0ZjI0LWMzYmUtYjEwMy05NWE5LTU5ZjY5N2FiNGU2YgFEcmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcubW92ZVNlbGVjdGlvbkJhY2sudGl0bGUBRnJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLm1vdmVTZWxlY3Rpb25CYWNrLnRvb2x0aXABFGVkaXRvcjptb3ZlU2VsZWN0aW9uAQEAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjBlZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6bW92ZVNlbGVjdGlvbkxlZnQlAAAAAgAAAAVwcmVzcwEBJGI0YzhhYjNhLTVkYTctODkyYS1jYmJjLTQ4OWE5NmNiODhhZQFEcmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcubW92ZVNlbGVjdGlvbkxlZnQudGl0bGUBRnJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLm1vdmVTZWxlY3Rpb25MZWZ0LnRvb2x0aXABFGVkaXRvcjptb3ZlU2VsZWN0aW9uAQIAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjFlZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6bW92ZVNlbGVjdGlvblJpZ2h0JwAAAAIAAAAFcHJlc3MBASQ1OTU1OWQ2Zi0xNDQyLWVhMDktZDE5ZS1kOTFjZjFlNTIwMGIBRXJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLm1vdmVTZWxlY3Rpb25SaWdodC50aXRsZQFHcmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcubW92ZVNlbGVjdGlvblJpZ2h0LnRvb2x0aXABFGVkaXRvcjptb3ZlU2VsZWN0aW9uAQMAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbi5lZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6bW92ZVNlbGVjdGlvblVwIQAAAAIAAAAFcHJlc3MBASRlMWIyOTFhMC1kODk4LTYwMTQtMzc3Yi1kNDNhNzg3ZWUwNjcBQnJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLm1vdmVTZWxlY3Rpb25VcC50aXRsZQFEcmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcubW92ZVNlbGVjdGlvblVwLnRvb2x0aXABFGVkaXRvcjptb3ZlU2VsZWN0aW9uAQQAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjBlZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6bW92ZVNlbGVjdGlvbkRvd24iAAAAAgAAAAVwcmVzcwEBJDNmMTYwOTRlLTZmOWEtNjZmZS1mNGZhLTFmZjk4Njk0OTljYQFEcmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcubW92ZVNlbGVjdGlvbkRvd24udGl0bGUBRnJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLm1vdmVTZWxlY3Rpb25Eb3duLnRvb2x0aXABFGVkaXRvcjptb3ZlU2VsZWN0aW9uAQUAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbillZGl0b3I6c2VsZWN0aW9uVG9vbDpxdWlja01vdmU6bnVkZ2U6bGVmdCUAAAAKAAAABXByZXNzAQEkNTRiNGY1MTAtNmQ5Mi00YmE3LTcwYzUtZTlhM2U1ZWQwMTg2AUtyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5xdWlja01vdmVNb2RlLm51ZGdlLmxlZnQudGl0bGUBTXJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLnF1aWNrTW92ZU1vZGUubnVkZ2UubGVmdC50b29sdGlwAQxlZGl0b3I6bnVkZ2UBAgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbiplZGl0b3I6c2VsZWN0aW9uVG9vbDpxdWlja01vdmU6bnVkZ2U6cmlnaHQnAAAACgAAAAVwcmVzcwEBJGNiOTEzMDYyLThmZDktNTczOC0wNGQwLWI0ODI1NmJiYTNiNgFMcmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcucXVpY2tNb3ZlTW9kZS5udWRnZS5yaWdodC50aXRsZQFOcmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcucXVpY2tNb3ZlTW9kZS5udWRnZS5yaWdodC50b29sdGlwAQxlZGl0b3I6bnVkZ2UBAwAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbixlZGl0b3I6c2VsZWN0aW9uVG9vbDpxdWlja01vdmU6bnVkZ2U6Zm9yd2FyZCYAAAAKAAAABXByZXNzAQEkNzdmMDIxMTYtOTBiZS0zZThlLWNjMjctODRkNjFhYjlmYmQ3AU5yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5xdWlja01vdmVNb2RlLm51ZGdlLmZvcndhcmQudGl0bGUBUHJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLnF1aWNrTW92ZU1vZGUubnVkZ2UuZm9yd2FyZC50b29sdGlwAQxlZGl0b3I6bnVkZ2UBAAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbi1lZGl0b3I6c2VsZWN0aW9uVG9vbDpxdWlja01vdmU6bnVkZ2U6YmFja3dhcmQoAAAACgAAAAVwcmVzcwEBJGI0Zjc5YjQzLTJlYzQtYTM2NC1kY2FiLTM2YTY0NWNjMGYzOAFPcmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcucXVpY2tNb3ZlTW9kZS5udWRnZS5iYWNrd2FyZC50aXRsZQFRcmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcucXVpY2tNb3ZlTW9kZS5udWRnZS5iYWNrd2FyZC50b29sdGlwAQxlZGl0b3I6bnVkZ2UBAQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbidlZGl0b3I6c2VsZWN0aW9uVG9vbDpxdWlja01vdmU6bnVkZ2U6dXAhAAAACgAAAAVwcmVzcwEBJGIxZDA5ZmU3LTU2MjgtNTI3Yi0yN2RkLWFjZjhjYWYxNTExMgFJcmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcucXVpY2tNb3ZlTW9kZS5udWRnZS51cC50aXRsZQFLcmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcucXVpY2tNb3ZlTW9kZS5udWRnZS51cC50b29sdGlwAQxlZGl0b3I6bnVkZ2UBBAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbillZGl0b3I6c2VsZWN0aW9uVG9vbDpxdWlja01vdmU6bnVkZ2U6ZG93biIAAAAKAAAABXByZXNzAQEkZGE2NjVhNTEtYjZjMy1lYzliLWQ2NjYtNjJmYzU1NDhkNTYyAUtyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5xdWlja01vdmVNb2RlLm51ZGdlLmRvd24udGl0bGUBTXJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLnF1aWNrTW92ZU1vZGUubnVkZ2UuZG93bi50b29sdGlwAQxlZGl0b3I6bnVkZ2UBBQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbihlZGl0b3I6c2VsZWN0aW9uVG9vbDpxdWlja01vdmU6Y29weTpsZWZ0JQAAAAYAAAAFcHJlc3MBASQxNjVhMDU1Ny1jOTg1LTUzNWYtZGFmYS1mZjcyMzliN2ZkYTABSnJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLnF1aWNrTW92ZU1vZGUuY29weS5sZWZ0LnRpdGxlAUxyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5xdWlja01vdmVNb2RlLmNvcHkubGVmdC50b29sdGlwAQxlZGl0b3I6bnVkZ2UBCAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbillZGl0b3I6c2VsZWN0aW9uVG9vbDpxdWlja01vdmU6Y29weTpyaWdodCcAAAAGAAAABXByZXNzAQEkZDNjMjQ0NzAtYzgxMy1jMmU2LWJjN2MtMzBiNWIyZmNkOWMyAUtyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5xdWlja01vdmVNb2RlLmNvcHkucmlnaHQudGl0bGUBTXJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLnF1aWNrTW92ZU1vZGUuY29weS5yaWdodC50b29sdGlwAQxlZGl0b3I6bnVkZ2UBCQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbitlZGl0b3I6c2VsZWN0aW9uVG9vbDpxdWlja01vdmU6Y29weTpmb3J3YXJkJgAAAAYAAAAFcHJlc3MBASQ5YmIzOTBhOS05ODJiLTViNTUtNjY3OC1lZmNhMmQxYjBhZGUBTXJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLnF1aWNrTW92ZU1vZGUuY29weS5mb3J3YXJkLnRpdGxlAU9yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5xdWlja01vdmVNb2RlLmNvcHkuZm9yd2FyZC50b29sdGlwAQxlZGl0b3I6bnVkZ2UBBgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbixlZGl0b3I6c2VsZWN0aW9uVG9vbDpxdWlja01vdmU6Y29weTpiYWNrd2FyZCgAAAAGAAAABXByZXNzAQEkOWY0NDhiOTQtYWUwYi1lYTg1LTE1NWEtYTYzZjZlNTdhMDczAU5yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5xdWlja01vdmVNb2RlLmNvcHkuYmFja3dhcmQudGl0bGUBUHJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLnF1aWNrTW92ZU1vZGUuY29weS5iYWNrd2FyZC50b29sdGlwAQxlZGl0b3I6bnVkZ2UBBwAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbiZlZGl0b3I6c2VsZWN0aW9uVG9vbDpxdWlja01vdmU6Y29weTp1cCEAAAAGAAAABXByZXNzAQEkYTcwYmJlYzItYTU1YS1iZTdjLTQzM2QtMTNlYjFhMGY2MDc1AUhyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5xdWlja01vdmVNb2RlLmNvcHkudXAudGl0bGUBSnJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLnF1aWNrTW92ZU1vZGUuY29weS51cC50b29sdGlwAQxlZGl0b3I6bnVkZ2UBCgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbihlZGl0b3I6c2VsZWN0aW9uVG9vbDpxdWlja01vdmU6Y29weTpkb3duIgAAAAYAAAAFcHJlc3MBASRkOGNjMjQ4OC1lOGJhLWVhNGItYTI4OC00NzcyODMxY2E4MGMBSnJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLnF1aWNrTW92ZU1vZGUuY29weS5kb3duLnRpdGxlAUxyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5xdWlja01vdmVNb2RlLmNvcHkuZG93bi50b29sdGlwAQxlZGl0b3I6bnVkZ2UBCwAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbiVlZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6c2VsZWN0DQAAAAEAAAAFcHJlc3MBASQxNWYyODVmNS1kYWY2LWYyYjAtMGFlNy1jMjgxNmNhMzllMWMBOXJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLnNlbGVjdC50aXRsZQE7cmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcuc2VsZWN0LnRvb2x0aXABFGVkaXRvcjptYWtlU2VsZWN0aW9uAQEAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbi1lZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6c2VsZWN0TXVsdGlwbGUNAAAACAAAAAVwcmVzcwEBJDdjM2Y3OWQ1LTU4ZDMtNzgxMS0xMGQxLWZhZWU4MTQ5MWRjZQFBcmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcuc2VsZWN0TXVsdGlwbGUudGl0bGUBQ3Jlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLnNlbGVjdE11bHRpcGxlLnRvb2x0aXABFGVkaXRvcjptYWtlU2VsZWN0aW9uAQIAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbiVlZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6Z3Jvd1VwIQAAAAgAAAAFcHJlc3MBASQ2MWE5Mjg0MS01NzdjLTg4M2EtMGZjNy1iYzA5YjlhNDI4YjYBOXJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLmdyb3dVcC50aXRsZQE7cmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcuZ3Jvd1VwLnRvb2x0aXABFGVkaXRvcjpzaXplU2VsZWN0aW9uAQAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbidlZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6Z3Jvd0Rvd24iAAAACAAAAAVwcmVzcwEBJGQ1OTczMmU0LTk1MWEtMjg4MC01NDM3LWEzYjYzZmEyMjQxNAE7cmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcuZ3Jvd0Rvd24udGl0bGUBPXJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLmdyb3dEb3duLnRvb2x0aXABFGVkaXRvcjpzaXplU2VsZWN0aW9uAQAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbiplZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6Z3Jvd0ZvcndhcmQmAAAACAAAAAVwcmVzcwEBJDkxZjQzZGU4LTcyMDItOTRiYS1kOWM5LWQ5ODJiNzA4NGQwYwE+cmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcuZ3Jvd0ZvcndhcmQudGl0bGUBQHJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLmdyb3dGb3J3YXJkLnRvb2x0aXABFGVkaXRvcjpzaXplU2VsZWN0aW9uAQAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbidlZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6Z3Jvd0JhY2soAAAACAAAAAVwcmVzcwEBJDJjZDRiYTg1LTA3NDMtNjY1NS00NjBiLTAxYWVhZTc0ZmY3NQE7cmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcuZ3Jvd0JhY2sudGl0bGUBPXJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLmdyb3dCYWNrLnRvb2x0aXABFGVkaXRvcjpzaXplU2VsZWN0aW9uAQAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbidlZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6Z3Jvd0xlZnQlAAAACAAAAAVwcmVzcwEBJDg4NGU2OTQxLTM2ZTItYzI3MS1jNGEzLTc0NTViY2ZhMjZkOAE7cmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcuZ3Jvd0xlZnQudGl0bGUBPXJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLmdyb3dMZWZ0LnRvb2x0aXABFGVkaXRvcjpzaXplU2VsZWN0aW9uAQAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbihlZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6Z3Jvd1JpZ2h0JwAAAAgAAAAFcHJlc3MBASQwNGU4M2RmYS1jNTc0LTE1N2QtNzNlNy0yMDQ2MGRlNDdhMGQBPHJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLmdyb3dSaWdodC50aXRsZQE+cmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcuZ3Jvd1JpZ2h0LnRvb2x0aXABFGVkaXRvcjpzaXplU2VsZWN0aW9uAQAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbidlZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6c2hyaW5rVXAhAAAABAAAAAVwcmVzcwEBJDgzOTA3MmVhLTU0NTktYmNlOS02MDcxLWFhNjM1Mzc2ZDQyZAE7cmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcuc2hyaW5rVXAudGl0bGUBPXJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLnNocmlua1VwLnRvb2x0aXABFGVkaXRvcjpzaXplU2VsZWN0aW9uAQEAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbillZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6c2hyaW5rRG93biIAAAAEAAAABXByZXNzAQEkNzZmN2M1ZjktN2M4OC1lNjgwLTcwNDMtYjVhNTZhNWJlZTdmAT1yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5zaHJpbmtEb3duLnRpdGxlAT9yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5zaHJpbmtEb3duLnRvb2x0aXABFGVkaXRvcjpzaXplU2VsZWN0aW9uAQEAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbixlZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6c2hyaW5rRm9yd2FyZCYAAAAEAAAABXByZXNzAQEkNjNmZGE4YTYtMzUzZS1hNmZiLWU5MWUtOTYzZmUzM2FjYWY2AUByZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5zaHJpbmtGb3J3YXJkLnRpdGxlAUJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5zaHJpbmtGb3J3YXJkLnRvb2x0aXABFGVkaXRvcjpzaXplU2VsZWN0aW9uAQEAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbillZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6c2hyaW5rQmFjaygAAAAEAAAABXByZXNzAQEkZDM5YjlkNjItNjdhYi00YmQzLTNlOGMtMTgxMDhlN2M3YjA4AT1yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5zaHJpbmtCYWNrLnRpdGxlAT9yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5zaHJpbmtCYWNrLnRvb2x0aXABFGVkaXRvcjpzaXplU2VsZWN0aW9uAQEAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbillZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6c2hyaW5rTGVmdCUAAAAEAAAABXByZXNzAQEkNmZhNmI0NmUtNDkwOS1hMmI5LTczMGMtYzI2NDRjYmVmNzliAT1yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5zaHJpbmtMZWZ0LnRpdGxlAT9yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5zaHJpbmtMZWZ0LnRvb2x0aXABFGVkaXRvcjpzaXplU2VsZWN0aW9uAQEAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbiplZGl0b3I6c2VsZWN0aW9uVG9vbEtleUJpbmRpbmc6c2hyaW5rUmlnaHQnAAAABAAAAAVwcmVzcwEBJDJkNGMzZDM5LTYwMzctNGViNi0zOTAyLWFhNzU3N2E1YjZhZAE+cmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcuc2hyaW5rUmlnaHQudGl0bGUBQHJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLnNocmlua1JpZ2h0LnRvb2x0aXABFGVkaXRvcjpzaXplU2VsZWN0aW9uAQEAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZSllZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnRvZ2dsZVNlbGVjdGlvblMAAAAEAAAABXByZXNzAQEkNjU5NzBkNmMtYjRjYi1mYTkxLTllYWMtZDIzYWY1NjRiMTkwAT1yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy50b2dnbGVUb29sLnRpdGxlAT9yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy50b2dnbGVUb29sLnRvb2x0aXABFWVkaXRvcjp0b29sQWN0aXZhdGlvbgEAAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DkFjdGlvbkJhcjpEYXRhBmNyZWF0ZQH9AnsiYWN0aW9uSWQiOiI4ZDFkMWRjMC03YzI2LTY2ZjctY2JmYi1lNDI0OGMwYmQxNDEiLCJjYXRlZ29yeSI6IkNvcmUiLCJlbmFibGVkIjpmYWxzZSwiaWNvbiI6InBhY2s6Ly90ZXh0dXJlcy9lZGl0b3IvRmlsbC5wbmciLCJpZCI6ImVkaXRvcjphY3Rpb25CYXJJdGVtOmZpbGwiLCJsYWJlbCI6InJlc291cmNlUGFjay5lZGl0b3IuYWN0aW9uQmFyLmZpbGwiLCJ0b29sdGlwRGVzY3JpcHRpb24iOiJyZXNvdXJjZVBhY2suZWRpdG9yLmFjdGlvbkJhci5maWxsLnRvb2x0aXBEZXNjcmlwdGlvbiIsInRvb2x0aXBUaXRsZSI6InJlc291cmNlUGFjay5lZGl0b3IuYWN0aW9uQmFyLmZpbGwudG9vbHRpcFRpdGxlIiwidmlzaWJsZSI6dHJ1ZX0KARllZGl0b3I6YWN0aW9uQmFySXRlbTpmaWxsAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAVx7ImFjdGlvbklkIjoiOGQxZDFkYzAtN2MyNi02NmY3LWNiZmItZTQyNDhjMGJkMTQxIiwiY29udHJvbElkIjoiZWRpdG9yOmFjdGlvbkJhckl0ZW06ZmlsbCJ9CgEZZWRpdG9yOmFjdGlvbkJhckl0ZW06ZmlsbAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZStlZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOmRlc2VsZWN0U2VsZWN0aW9uRAAAAAQAAAAFcHJlc3MBASQ0ZDJmNmE5OS01OWMyLWNhY2EtMGMzOS1mYWM5ZmQ4NmU1NzcBO3Jlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5rZXlCaW5kaW5nLmRlc2VsZWN0LnRpdGxlAT1yZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wua2V5QmluZGluZy5kZXNlbGVjdC50b29sdGlwAQ5lZGl0b3I6Z2VuZXJhbAEGAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbidlZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnF1aWNrTW92ZU1vZGVOAAAAAQAAAAVwcmVzcwEBJDEzMDU5N2FjLWQwYmEtNDM0Yi00OWM1LWZjMTBjMjVhMDIyNwFAcmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcucXVpY2tNb3ZlTW9kZS50aXRsZQFCcmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmtleUJpbmRpbmcucXVpY2tNb3ZlTW9kZS50b29sdGlwAQxlZGl0b3I6bW9kZXMBAQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbiQ1YTFjYjQ1Ny1iZDhhLTQ3OTktYWQ2MC03Mzk1Zjc0MGU3ZmYSAAAADwAAAAVwcmVzcwABJGNiYzA1YjE1LWY5NmYtYWQ0ZS0xMTdjLTdlYTExMzQxMzRjZgAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbiRlZjFiZWZiMS04NWM0LWYzZDktY2NkMC05Y2RiMDZkMzY2OTkQAAAADwAAAAVwcmVzcwABJDc2Njc3NWMxLWQ0ZDYtNTNiNi0wOTc4LTA1ZjY3NjgxNTAzNQAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'LW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbiQ4YjI5YjI4ZS05MTJjLWFkNzMtMGFhZi1iNjlmZGQ0Mzk4YjIRAAAADwAAAAVwcmVzcwABJDE0Y2Q2MDdiLWUyZjQtYThhOS1mZGFkLWVkYzRjOWM4MTFkYQAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiMGNiOTRmZTItOTIwYS1kODU0LTliOTYtZDY2Mjg0NmFjMTBmIiwiZW5hYmxlZCI6ZmFsc2UsImlkIjoiYmM3ODhhNTUtOTQ0Zi1hNzdmLWFlMzktZGYxYjFiYWRjOTcxIiwibGFiZWwiOiJyZXNvdXJjZVBhY2suZWRpdG9yLm1lbnVCYXIuZWRpdC51bmRvIiwicGFyZW50SWQiOiJlZGl0b3I6bWVudTplZGl0Iiwic29ydEluZGV4IjowLCJ0b29sdGlwIjoicmVzb3VyY2VQYWNrLmVkaXRvci5tZW51QmFyLmVkaXQudW5kby50b29sdGlwIiwidmlzaWJsZSI6dHJ1ZX0KASRiYzc4OGE1NS05NDRmLWE3N2YtYWUzOS1kZjFiMWJhZGM5NzEAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiMGNiOTRmZTItOTIwYS1kODU0LTliOTYtZDY2Mjg0NmFjMTBmIiwiY29udHJvbElkIjoiYmM3ODhhNTUtOTQ0Zi1hNzdmLWFlMzktZGYxYjFiYWRjOTcxIn0KASRiYzc4OGE1NS05NDRmLWE3N2YtYWUzOS1kZjFiMWJhZGM5NzEAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUBNnsiY2hpbGRyZW4iOlsiYmM3ODhhNTUtOTQ0Zi1hNzdmLWFlMzktZGYxYjFiYWRjOTcxIl19CgEQZWRpdG9yOm1lbnU6ZWRpdAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiZWNlZTRlMzEtYjVjMy04NmIzLWNhY2QtNmUyZjY0NDg5NGVlIiwiZW5hYmxlZCI6ZmFsc2UsImlkIjoiZDgwMjc2N2ItZjI3YS1kYTNiLWQ1YzktOWQ2MzBmZDI5MWJiIiwibGFiZWwiOiJyZXNvdXJjZVBhY2suZWRpdG9yLm1lbnVCYXIuZWRpdC5yZWRvIiwicGFyZW50SWQiOiJlZGl0b3I6bWVudTplZGl0Iiwic29ydEluZGV4IjoxLCJ0b29sdGlwIjoicmVzb3VyY2VQYWNrLmVkaXRvci5tZW51QmFyLmVkaXQucmVkby50b29sdGlwIiwidmlzaWJsZSI6dHJ1ZX0KASRkODAyNzY3Yi1mMjdhLWRhM2ItZDVjOS05ZDYzMGZkMjkxYmIAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiZWNlZTRlMzEtYjVjMy04NmIzLWNhY2QtNmUyZjY0NDg5NGVlIiwiY29udHJvbElkIjoiZDgwMjc2N2ItZjI3YS1kYTNiLWQ1YzktOWQ2MzBmZDI5MWJiIn0KASRkODAyNzY3Yi1mMjdhLWRhM2ItZDVjOS05ZDYzMGZkMjkxYmIAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUBXXsiY2hpbGRyZW4iOlsiYmM3ODhhNTUtOTQ0Zi1hNzdmLWFlMzktZGYxYjFiYWRjOTcxIiwiZDgwMjc2N2ItZjI3YS1kYTNiLWQ1YzktOWQ2MzBmZDI5MWJiIl19CgEQZWRpdG9yOm1lbnU6ZWRpdAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DkFjdGlvbkJhcjpEYXRhBmNyZWF0ZQH9AnsiYWN0aW9uSWQiOiIwY2I5NGZlMi05MjBhLWQ4NTQtOWI5Ni1kNjYyODQ2YWMxMGYiLCJjYXRlZ29yeSI6IkNvcmUiLCJlbmFibGVkIjpmYWxzZSwiaWNvbiI6InVuZG9JY29uIiwiaWQiOiJlZGl0b3I6YWN0aW9uQmFySXRlbTp1bmRvIiwibGFiZWwiOiJyZXNvdXJjZVBhY2suZWRpdG9yLmFjdGlvbkJhci51bmRvIiwidG9vbHRpcERlc2NyaXB0aW9uIjoicmVzb3VyY2VQYWNrLmVkaXRvci5hY3Rpb25CYXIudW5kby50b29sdGlwRGVzY3JpcHRpb24iLCJ0b29sdGlwVGl0bGUiOiJyZXNvdXJjZVBhY2suZWRpdG9yLmFjdGlvbkJhci51bmRvLnRvb2x0aXBUaXRsZSIsInZpc2libGUiOnRydWV9CgEZZWRpdG9yOmFjdGlvbkJhckl0ZW06dW5kbwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAVx7ImFjdGlvbklkIjoiMGNiOTRmZTItOTIwYS1kODU0LTliOTYtZDY2Mjg0NmFjMTBmIiwiY29udHJvbElkIjoiZWRpdG9yOmFjdGlvbkJhckl0ZW06dW5kbyJ9CgEZZWRpdG9yOmFjdGlvbkJhckl0ZW06dW5kbwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DkFjdGlvbkJhcjpEYXRhBmNyZWF0ZQH9AnsiYWN0aW9uSWQiOiJlY2VlNGUzMS1iNWMzLTg2YjMtY2FjZC02ZTJmNjQ0ODk0ZWUiLCJjYXRlZ29yeSI6IkNvcmUiLCJlbmFibGVkIjpmYWxzZSwiaWNvbiI6InJlZG9JY29uIiwiaWQiOiJlZGl0b3I6YWN0aW9uQmFySXRlbTpyZWRvIiwibGFiZWwiOiJyZXNvdXJjZVBhY2suZWRpdG9yLmFjdGlvbkJhci5yZWRvIiwidG9vbHRpcERlc2NyaXB0aW9uIjoicmVzb3VyY2VQYWNrLmVkaXRvci5hY3Rpb25CYXIucmVkby50b29sdGlwRGVzY3JpcHRpb24iLCJ0b29sdGlwVGl0bGUiOiJyZXNvdXJjZVBhY2suZWRpdG9yLmFjdGlvbkJhci5yZWRvLnRvb2x0aXBUaXRsZSIsInZpc2libGUiOnRydWV9CgEZZWRpdG9yOmFjdGlvbkJhckl0ZW06cmVkbwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAVx7ImFjdGlvbklkIjoiZWNlZTRlMzEtYjVjMy04NmIzLWNhY2QtNmUyZjY0NDg5NGVlIiwiY29udHJvbElkIjoiZWRpdG9yOmFjdGlvbkJhckl0ZW06cmVkbyJ9CgEZZWRpdG9yOmFjdGlvbkJhckl0ZW06cmVkbwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'DWdsb2JhbC5lZGl0b3IcZWRpdG9yOmdsb2JhbEtleUJpbmRpbmc6dW5kb1oAAAAEAAAABXByZXNzAQEkMGNiOTRmZTItOTIwYS1kODU0LTliOTYtZDY2Mjg0NmFjMTBmATVyZXNvdXJjZVBhY2suZWRpdG9yLnRyYW5zYWN0aW9uLmtleUJpbmRpbmcudW5kby50aXRsZQE3cmVzb3VyY2VQYWNrLmVkaXRvci50cmFuc2FjdGlvbi5rZXlCaW5kaW5nLnVuZG8udG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBAAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'DWdsb2JhbC5lZGl0b3IcZWRpdG9yOmdsb2JhbEtleUJpbmRpbmc6cmVkb1kAAAAEAAAABXByZXNzAQEkZWNlZTRlMzEtYjVjMy04NmIzLWNhY2QtNmUyZjY0NDg5NGVlATVyZXNvdXJjZVBhY2suZWRpdG9yLnRyYW5zYWN0aW9uLmtleUJpbmRpbmcucmVkby50aXRsZQE3cmVzb3VyY2VQYWNrLmVkaXRvci50cmFuc2FjdGlvbi5rZXlCaW5kaW5nLnJlZG8udG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBAQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'Dk1vZGFsVG9vbDpEYXRhBmNyZWF0ZQH9BHsiYWN0aW9uSWQiOiI1YjgzZTc5ZC01MjU0LTZlNDEtZTRkMi0yODc2MDU3ZTljOTAiLCJlbmFibGVkIjp0cnVlLCJpY29uIjoicGFjazovL3RleHR1cmVzL2VkaXRvci9CcnVzaC5wbmc/ZmlsdGVyaW5nPXBvaW50IiwiaWQiOiJlZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlciIsImlucHV0Q29udGV4dElkIjoibW9kYWxUb29sQ29udGV4dElkOmVkaXRvcjptb2RhbFRvb2w6YnJ1c2hQYWludGVyIiwidGl0bGUiOiJyZXNvdXJjZVBhY2suZWRpdG9yLmJydXNoUGFpbnQudGl0bGUiLCJ0b29sR3JvdXBJZCI6Im1pbmVjcmFmdDpjb3JlIiwidG9vbHRpcCI6eyJkZXNjcmlwdGlvbiI6eyJpZCI6InJlc291cmNlUGFjay5lZGl0b3IuYnJ1c2hQYWludC50b29sLnRvb2x0aXAiLCJwcm9wcyI6WyJbfippbnB1dHwkaWQ9ZWRpdG9yOnRvb2xNb2RlS2V5QmluZGluZzp0b2dnbGVQZW5jaWxCcnVzaE1vZGV8JGZvcm1hdD1bKmlucHV0XX5dIl19LCJpbWFnZSI6InBhY2s6Ly90ZXh0dXJlcy9lZGl0b3IvQnJ1c2guZ2lmIn0sInZpc2libGUiOnRydWV9CgEdZWRpdG9yOm1vZGFsVG9vbDpicnVzaFBhaW50ZXIAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWB7ImFjdGlvbklkIjoiNWI4M2U3OWQtNTI1NC02ZTQxLWU0ZDItMjg3NjA1N2U5YzkwIiwiY29udHJvbElkIjoiZWRpdG9yOm1vZGFsVG9vbDpicnVzaFBhaW50ZXIifQoBHWVkaXRvcjptb2RhbFRvb2w6YnJ1c2hQYWludGVyAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZSllZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnRvZ2dsZUJydXNoTW9kZUIAAAAEAAAABXByZXNzAQEkNWI4M2U3OWQtNTI1NC02ZTQxLWU0ZDItMjg3NjA1N2U5YzkwAURyZXNvdXJjZVBhY2suZWRpdG9yLmJydXNoUGFpbnQuaW5wdXRDb250ZXh0LmFjdGl2YXRlQnJ1c2hQYWludC50aXRsZQFGcmVzb3VyY2VQYWNrLmVkaXRvci5icnVzaFBhaW50LmlucHV0Q29udGV4dC5hY3RpdmF0ZUJydXNoUGFpbnQudG9vbHRpcAEVZWRpdG9yOnRvb2xBY3RpdmF0aW9uAQEAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'Dk1vZGFsVG9vbDpEYXRhBnVwZGF0ZQEnImZiMjNmYTM0LTBhMWEtNDlkZi03NzZlLWZlYWYwOTI4ZTA5OCIKAR1lZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcgABBnBhbmVJZA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcktlZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckZvcndhcmQmAAAAAQAAAAVwcmVzcwEBJDU3MTZiOWVhLWY1ZTQtMzVhNS0wYmUwLTdkN2IxODA1ZTcyMQFIcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JGb3J3YXJkLnRpdGxlAUpyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckZvcndhcmQudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQEAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlckhlZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckJhY2soAAAAAQAAAAVwcmVzcwEBJGY1NmZkZmMxLTM2MWUtMmJiMy0yMGEyLWNkYTA4OGE2ODYzMQFFcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JCYWNrLnRpdGxlAUdyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckJhY2sudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQIAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlckhlZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckxlZnQlAAAAAQAAAAVwcmVzcwEBJDU1MTI4NTU2LTFjMDItNDI1NS0wMTRjLTIzYzZjNzRkMjc4ZgFFcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JMZWZ0LnRpdGxlAUdyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckxlZnQudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQMAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlckllZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvclJpZ2h0JwAAAAEAAAAFcHJlc3MBASQyYzdhYzVkZC1iMTFlLTJhY2EtYjJmNC02NzI5MTEwY2Y4ZWIBRnJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yUmlnaHQudGl0bGUBSHJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yUmlnaHQudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQQAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlckZlZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvclVwIQAAAAEAAAAFcHJlc3MBASRkYWMxMmZjOS1kODdlLWFjMzUtN2I2NC0yMDQxYjNjODgwMzEBQ3Jlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yVXAudGl0bGUBRXJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yVXAudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQUAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlckhlZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckRvd24iAAAAAQAAAAVwcmVzcwEBJDFmNmJlZmFjLWMzYjctYWEzYy1hNzE5LTcyYzMyYmI2M2M1MQFFcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JEb3duLnRpdGxlAUdyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckRvd24udG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQYAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlck1lZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6dG9nZ2xlTW91c2VUcmFja2luZ1QAAAABAAAABXByZXNzAQEkZmFlYjYxMzEtZWU4Ny1hZGQ1LTZhNTEtNmRiMmI3MTYzOTk5AUpyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcudG9nZ2xlTW91c2VUcmFja2luZy50aXRsZQFMcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLnRvZ2dsZU1vdXNlVHJhY2tpbmcudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQcAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MouseBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlciQyZjI0NWU0Yy1iYzgxLWU4MjQtMDQxMC04N2VmMzg1OTU2MTIFd2hlZWw=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlck9lZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6dG9nZ2xlQmxvY2tUYXJnZXRNb2RlQgAAAAEAAAAFcHJlc3MBASRmYzZmMWNkMy05NzNjLWQyZWYtYzhlMC00NmE2MGVmNWE4YjQBTHJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy50b2dnbGVCbG9ja1RhcmdldE1vZGUudGl0bGUBTnJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy50b2dnbGVCbG9ja1RhcmdldE1vZGUudG9vbHRpcAEMZWRpdG9yOm1vZGVzAQAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'ABpObyBzdG9yZWQgYmxvY2sgbWFzayBmb3VuZAAEaW5mbwZwbGF5ZXICCUV4dGVuc2lvbgpDb3JlRWRpdG9yB21lc3NhZ2UA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'ABpObyBzdG9yZWQgYmxvY2sgbWFzayBmb3VuZAAEaW5mbwZwbGF5ZXICCUV4dGVuc2lvbgpDb3JlRWRpdG9yB21lc3NhZ2UA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlckdlZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcjpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRVcCEAAAAMAAAABXByZXNzAQEkYmEzMDhhYmItZjNlZi03NWY2LWRjM2EtMTk3YzQxNTZhNmNlAURyZXNvdXJjZVBhY2suZWRpdG9yLkJydXNoUGFpbnRDb250cm9sLmtleWJpbmRpbmcubnVkZ2VPZmZzZXRVcC50aXRsZQFGcmVzb3VyY2VQYWNrLmVkaXRvci5CcnVzaFBhaW50Q29udHJvbC5rZXliaW5kaW5nLm51ZGdlT2Zmc2V0VXAudG9vbHRpcAENZWRpdG9yOm9mZnNldAEEAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlckllZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcjpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXREb3duIgAAAAwAAAAFcHJlc3MBASQ0MWRhZDkwZC03NmQ1LTY1NzQtYmYzNi02YWI0NDkwNTFjMzMBRnJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldERvd24udGl0bGUBSHJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldERvd24udG9vbHRpcAENZWRpdG9yOm9mZnNldAEFAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlckxlZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcjpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRGb3J3YXJkJgAAAAwAAAAFcHJlc3MBASQwODI0YjYwNi00YmVlLTcyNjItOGQ1Mi1mMzZmMjExYTQyNzQBSXJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEZvcndhcmQudGl0bGUBS3Jlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEZvcndhcmQudG9vbHRpcAENZWRpdG9yOm9mZnNldAEAAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlckllZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcjpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRCYWNrKAAAAAwAAAAFcHJlc3MBASQ1OGRlMTQ3ZC1kMjBhLTgzY2UtODY3OS04Zjk1ODNiMjliODkBRnJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEJhY2sudGl0bGUBSHJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEJhY2sudG9vbHRpcAENZWRpdG9yOm9mZnNldAEBAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlckllZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcjpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRMZWZ0JQAAAAwAAAAFcHJlc3MBASRiYWY1N2QzYS0zZDc1LTdkMDAtYWNkMS1kYWIyY2JjZDJjMTgBRnJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldExlZnQudGl0bGUBSHJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldExlZnQudG9vbHRpcAENZWRpdG9yOm9mZnNldAECAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlckplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcjpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRSaWdodCcAAAAMAAAABXByZXNzAQEkMDk4NDBhZmQtZWIyMy1hNWE0LWQwOGYtYzk1MGQ2YWE0ODljAUdyZXNvdXJjZVBhY2suZWRpdG9yLkJydXNoUGFpbnRDb250cm9sLmtleWJpbmRpbmcubnVkZ2VPZmZzZXRSaWdodC50aXRsZQFJcmVzb3VyY2VQYWNrLmVkaXRvci5CcnVzaFBhaW50Q29udHJvbC5rZXliaW5kaW5nLm51ZGdlT2Zmc2V0UmlnaHQudG9vbHRpcAENZWRpdG9yOm9mZnNldAEDAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlckJlZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlcjpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bWFza01hc2tNAAAAAQAAAAVwcmVzcwEBJGI2MDBiMjNmLTJmZDMtMzQ0Ni03ZDhlLTMxMmY1Zjk4NzRhNQE/cmVzb3VyY2VQYWNrLmVkaXRvci5CcnVzaFBhaW50Q29udHJvbC5rZXliaW5kaW5nLm1hc2tNYXNrLnRpdGxlAUFyZXNvdXJjZVBhY2suZWRpdG9yLkJydXNoUGFpbnRDb250cm9sLmtleWJpbmRpbmcubWFza01hc2sudG9vbHRpcAEMZWRpdG9yOm1vZGVzAQEAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MouseBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlciQ1NzNiMThjZC1iN2Q2LThiZTEtNzRlNS05ZWRkZGVmMTcyOWEGYnV0dG9u',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmJydXNoUGFpbnRlciFlZGl0b3I6YnJ1c2hQYWludGVyOnBhaW50QXRDdXJzb3INAAAAAQAAAAVwcmVzcwEBJDcxZGU4OWQ2LTljMDctNjQzNy01N2E4LTVkY2Q2N2ZkNTdhZgE5cmVzb3VyY2VQYWNrLmVkaXRvci5icnVzaFBhaW50LmlucHV0Q29udGV4dC5vbmVzaG90LnRpdGxlATtyZXNvdXJjZVBhY2suZWRpdG9yLmJydXNoUGFpbnQuaW5wdXRDb250ZXh0Lm9uZXNob3QudG9vbHRpcAERZWRpdG9yOm9wZXJhdGlvbnMBAQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'Dk1vZGFsVG9vbDpEYXRhBmNyZWF0ZQH9BHsiYWN0aW9uSWQiOiJhYmIyMzNjNi0wZWFkLTlhNmMtODljMi1lMDYwMmE4MDQxM2EiLCJlbmFibGVkIjp0cnVlLCJpY29uIjoicGFjazovL3RleHR1cmVzL2VkaXRvci9QZW5jaWwucG5nP2ZpbHRlcmluZz1wb2ludCIsImlkIjoiZWRpdG9yOm1vZGFsVG9vbDpwZW5jaWwiLCJpbnB1dENvbnRleHRJZCI6Im1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbCIsInRpdGxlIjoicmVzb3VyY2VQYWNrLmVkaXRvci5wZW5jaWwudG9vbC50aXRsZSIsInRvb2xHcm91cElkIjoibWluZWNyYWZ0OmNvcmUiLCJ0b29sdGlwIjp7ImRlc2NyaXB0aW9uIjp7ImlkIjoicmVzb3VyY2VQYWNrLmVkaXRvci5wZW5jaWwudG9vbC50b29sdGlwIiwicHJvcHMiOlsiW34qaW5wdXR8JGlkPWVkaXRvcjp0b29sTW9kZUtleUJpbmRpbmc6dG9nZ2xlUGVuY2lsQnJ1c2hNb2RlfCRmb3JtYXQ9WyppbnB1dF1+XSJdfSwiaW1hZ2UiOiJwYWNrOi8vdGV4dHVyZXMvZWRpdG9yL1BlbmNpbC5naWYifSwidmlzaWJsZSI6dHJ1ZX0KARdlZGl0b3I6bW9kYWxUb29sOnBlbmNpbAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAVp7ImFjdGlvbklkIjoiYWJiMjMzYzYtMGVhZC05YTZjLTg5YzItZTA2MDJhODA0MTNhIiwiY29udHJvbElkIjoiZWRpdG9yOm1vZGFsVG9vbDpwZW5jaWwifQoBF2VkaXRvcjptb2RhbFRvb2w6cGVuY2lsAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbBxlZGl0b3I6cGVuY2lsOnRvZ2dsZURyYXdNb2RlRAAAAAgAAAAFcHJlc3MBASRlMjU3NTFhZS01NWM1LWU3ZjQtN2YxYy03YzcxODNmOWMxMWQBOnJlc291cmNlUGFjay5lZGl0b3IucGVuY2lsLmtleWJpbmRpbmcudG9nZ2xlZHJhd3R5cGUudGl0bGUBPHJlc291cmNlUGFjay5lZGl0b3IucGVuY2lsLmtleWJpbmRpbmcudG9nZ2xlZHJhd3R5cGUudG9vbHRpcAEMZWRpdG9yOm1vZGVzAQAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbCNlZGl0b3I6cGVuY2lsOnRvZ2dsZU9yaWVudGF0aW9uTW9kZQAAAAAAAAAABXByZXNzAQEkNDM4ZGE2YWQtNTg0Zi02YmE3LWJlZDMtODdjNDllZDE5OGZlAT1yZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5rZXliaW5kaW5nLnRvZ2dsZW9yaWVudGF0aW9uLnRpdGxlAT9yZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5rZXliaW5kaW5nLnRvZ2dsZW9yaWVudGF0aW9uLnRvb2x0aXABDGVkaXRvcjptb2RlcwECAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbBxlZGl0b3I6cGVuY2lsOnRvZ2dsZUVkaXRNb2RlRQAAAAgAAAAFcHJlc3MBASQwOWUyOTYyOS1kNzI0LThlZjMtMTE1Ni02NDdmNDVmYTM4NDMBNnJlc291cmNlUGFjay5lZGl0b3IucGVuY2lsLmtleWJpbmRpbmcudG9nZ2xlbW9kZS50aXRsZQE4cmVzb3VyY2VQYWNrLmVkaXRvci5wZW5jaWwua2V5YmluZGluZy50b2dnbGVtb2RlLnRvb2x0aXABDGVkaXRvcjptb2RlcwEBAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbCRjMTQ4NmIwNy0xZDI2LWNmNmYtMTNkMy04MWNkNzI5MGE2ZjYRAAAADwAAAAVwcmVzcwABJGVhNGYxMmRlLTUyMTctZGUzYy04MGYxLWRiMTM3NGUzNzI5ZAAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'Dk1vZGFsVG9vbDpEYXRhBnVwZGF0ZQEnIjVhNmFkMDU0LWNjOTEtZDczNi00ZWFkLTYxMWQxZGJmYzhjZSIKARdlZGl0b3I6bW9kYWxUb29sOnBlbmNpbAABBnBhbmVJZA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'ABpObyBzdG9yZWQgYmxvY2sgbWFzayBmb3VuZAAEaW5mbwZwbGF5ZXICCUV4dGVuc2lvbgpDb3JlRWRpdG9yB21lc3NhZ2UA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'ABpObyBzdG9yZWQgYmxvY2sgbWFzayBmb3VuZAAEaW5mbwZwbGF5ZXICCUV4dGVuc2lvbgpDb3JlRWRpdG9yB21lc3NhZ2UA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbEFlZGl0b3I6bW9kYWxUb29sOnBlbmNpbDpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRVcCEAAAAMAAAABXByZXNzAQEkZTM4N2Q4NTMtMTFjZS1mYjU4LWJmN2QtMDI1MTU5ZDY3NTU3AURyZXNvdXJjZVBhY2suZWRpdG9yLkJydXNoUGFpbnRDb250cm9sLmtleWJpbmRpbmcubnVkZ2VPZmZzZXRVcC50aXRsZQFGcmVzb3VyY2VQYWNrLmVkaXRvci5CcnVzaFBhaW50Q29udHJvbC5rZXliaW5kaW5nLm51ZGdlT2Zmc2V0VXAudG9vbHRpcAENZWRpdG9yOm9mZnNldAEEAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbENlZGl0b3I6bW9kYWxUb29sOnBlbmNpbDpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXREb3duIgAAAAwAAAAFcHJlc3MBASRiMTJmOWE0Yi1hNGIyLWYzOGYtNzkwYS0zOGJjZGJhOTk2N2YBRnJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldERvd24udGl0bGUBSHJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldERvd24udG9vbHRpcAENZWRpdG9yOm9mZnNldAEFAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbEZlZGl0b3I6bW9kYWxUb29sOnBlbmNpbDpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRGb3J3YXJkJgAAAAwAAAAFcHJlc3MBASQ1OGYxM2I2Ny1lZDJiLWQxYzMtNmE2NS1mZmZjYTI3YWZmMjQBSXJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEZvcndhcmQudGl0bGUBS3Jlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEZvcndhcmQudG9vbHRpcAENZWRpdG9yOm9mZnNldAEAAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbENlZGl0b3I6bW9kYWxUb29sOnBlbmNpbDpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRCYWNrKAAAAAwAAAAFcHJlc3MBASQ5ZjI4Y2I3MC1iZmEwLWMwNDQtZGVjZS1lYWI1MjRhYmY5M2QBRnJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEJhY2sudGl0bGUBSHJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEJhY2sudG9vbHRpcAENZWRpdG9yOm9mZnNldAEBAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbENlZGl0b3I6bW9kYWxUb29sOnBlbmNpbDpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRMZWZ0JQAAAAwAAAAFcHJlc3MBASQxNDBmZDAwOS1kMTQwLTRkZWItODkxZi1jZTg3NjRhMDIyMzcBRnJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldExlZnQudGl0bGUBSHJlc291cmNlUGFjay5lZGl0b3IuQnJ1c2hQYWludENvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldExlZnQudG9vbHRpcAENZWRpdG9yOm9mZnNldAECAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbERlZGl0b3I6bW9kYWxUb29sOnBlbmNpbDpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRSaWdodCcAAAAMAAAABXByZXNzAQEkMzVkZGE1OTUtN2UxYy03MjdhLWU1NjMtOGI1NmQzOGM5MWQwAUdyZXNvdXJjZVBhY2suZWRpdG9yLkJydXNoUGFpbnRDb250cm9sLmtleWJpbmRpbmcubnVkZ2VPZmZzZXRSaWdodC50aXRsZQFJcmVzb3VyY2VQYWNrLmVkaXRvci5CcnVzaFBhaW50Q29udHJvbC5rZXliaW5kaW5nLm51ZGdlT2Zmc2V0UmlnaHQudG9vbHRpcAENZWRpdG9yOm9mZnNldAEDAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbDxlZGl0b3I6bW9kYWxUb29sOnBlbmNpbDpCcnVzaFBhaW50Q29udHJvbEtleWJpbmRpbmc6bWFza01hc2tNAAAAAQAAAAVwcmVzcwEBJDQ5NDAzMjg2LWMxNmMtOGY1Ni03Nzk4LWM4ZWQxNzEwM2YzZAE/cmVzb3VyY2VQYWNrLmVkaXRvci5CcnVzaFBhaW50Q29udHJvbC5rZXliaW5kaW5nLm1hc2tNYXNrLnRpdGxlAUFyZXNvdXJjZVBhY2suZWRpdG9yLkJydXNoUGFpbnRDb250cm9sLmtleWJpbmRpbmcubWFza01hc2sudG9vbHRpcAEMZWRpdG9yOm1vZGVzAQQAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MouseBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbCRjODAzZjEzZS0yMmU4LTcyZTktODI2Yy1kN2YxZTFiOTMzZTEGYnV0dG9u',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbBtlZGl0b3I6cGVuY2lsOnBhaW50QXRDdXJzb3INAAAAAQAAAAVwcmVzcwEBJDBjODE4OGFhLTRiYjMtMTgzMC1hNzM0LTI3NGQ1MzIzMjFiMgEzcmVzb3VyY2VQYWNrLmVkaXRvci5wZW5jaWwua2V5YmluZGluZy5vbmVzaG90LnRpdGxlATVyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5rZXliaW5kaW5nLm9uZXNob3QudG9vbHRpcAERZWRpdG9yOm9wZXJhdGlvbnMBAQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbEVlZGl0b3I6bW9kYWxUb29sOnBlbmNpbDpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckZvcndhcmQmAAAAAQAAAAVwcmVzcwEBJGU5ZTk1OTQwLTU2NzQtZDgzZS0xOWQ4LTkzZDkyMjhjNzA5MQFIcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JGb3J3YXJkLnRpdGxlAUpyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckZvcndhcmQudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQEAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbEJlZGl0b3I6bW9kYWxUb29sOnBlbmNpbDpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckJhY2soAAAAAQAAAAVwcmVzcwEBJGFhMTgwYzA2LTkxZDAtNzhhYS0yNGY2LTVhMDU3Njc5MTk5NAFFcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JCYWNrLnRpdGxlAUdyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckJhY2sudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQIAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbEJlZGl0b3I6bW9kYWxUb29sOnBlbmNpbDpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckxlZnQlAAAAAQAAAAVwcmVzcwEBJDFkYjFiYTJkLTdkNjYtZmNiMy03MTI5LTMwZDI1NzBhODUwMAFFcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JMZWZ0LnRpdGxlAUdyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckxlZnQudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQMAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbENlZGl0b3I6bW9kYWxUb29sOnBlbmNpbDpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvclJpZ2h0JwAAAAEAAAAFcHJlc3MBASRjMGQ3NTRhNC04MzcxLWY4NmItYzkxMC03ZmQ5NjQyYmQyYjIBRnJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yUmlnaHQudGl0bGUBSHJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yUmlnaHQudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQQAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbEBlZGl0b3I6bW9kYWxUb29sOnBlbmNpbDpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvclVwIQAAAAEAAAAFcHJlc3MBASQ4NjdlZDA4Yy02NTFkLTM5NDUtZDMyYS0xZDRiNTViMjgyYzkBQ3Jlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yVXAudGl0bGUBRXJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yVXAudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQUAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbEJlZGl0b3I6bW9kYWxUb29sOnBlbmNpbDpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckRvd24iAAAAAQAAAAVwcmVzcwEBJDM1YTQ5NjYxLWJlYjctNGEzNi00NTAwLTM2YmEzNmU1YWE0ZQFFcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JEb3duLnRpdGxlAUdyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckRvd24udG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQYAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbEdlZGl0b3I6bW9kYWxUb29sOnBlbmNpbDpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6dG9nZ2xlTW91c2VUcmFja2luZ1QAAAABAAAABXByZXNzAQEkZGMwNWU0NGItMTk3My0yY2Y0LTU4YjYtMzA5MGIyM2NhOTlmAUpyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcudG9nZ2xlTW91c2VUcmFja2luZy50aXRsZQFMcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLnRvZ2dsZU1vdXNlVHJhY2tpbmcudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQcAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MouseBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbCQ3N2YzZTI0My1jYzZjLTNkNjMtOWFjNi1iODliYzMzNjI0Y2EFd2hlZWw=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'Km1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBlbmNpbEllZGl0b3I6bW9kYWxUb29sOnBlbmNpbDpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6dG9nZ2xlQmxvY2tUYXJnZXRNb2RlQgAAAAEAAAAFcHJlc3MBASQwYjM3ZTU4MS02MWY5LTI4NTktMWU4Mi02MDU2ODI1OGIzM2UBTHJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy50b2dnbGVCbG9ja1RhcmdldE1vZGUudGl0bGUBTnJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy50b2dnbGVCbG9ja1RhcmdldE1vZGUudG9vbHRpcAEMZWRpdG9yOm1vZGVzAQMAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZS9lZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnRvZ2dsZVBlbmNpbEJydXNoTW9kZSAAAAABAAAABXByZXNzAQEkYWJiMjMzYzYtMGVhZC05YTZjLTg5YzItZTA2MDJhODA0MTNhAStyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5rZXliaW5kaW5nLnRpdGxlAS1yZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5rZXliaW5kaW5nLnRvb2x0aXABFWVkaXRvcjp0b29sQWN0aXZhdGlvbgECAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZSdlZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOmNvcHlTZWxlY3Rpb25DAAAABAAAAAVwcmVzcwEBJDIwMmQ4ZWJjLTJiMWUtOWE0Zi05OTNhLWNkYzM2ZWMxYzMxNAEzcmVzb3VyY2VQYWNrLmVkaXRvci5jb3B5cGFzdGUua2V5QmluZGluZy5jb3B5LnRpdGxlATVyZXNvdXJjZVBhY2suZWRpdG9yLmNvcHlwYXN0ZS5rZXlCaW5kaW5nLmNvcHkudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBAwAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZSZlZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOmN1dFNlbGVjdGlvblgAAAAEAAAABXByZXNzAQEkMzc4NmU4M2YtOTMxZS0zMzU2LWQyYWUtMTUxZTI4NTk4NGQ2ATJyZXNvdXJjZVBhY2suZWRpdG9yLmNvcHlwYXN0ZS5rZXlCaW5kaW5nLmN1dC50aXRsZQE0cmVzb3VyY2VQYWNrLmVkaXRvci5jb3B5cGFzdGUua2V5QmluZGluZy5jdXQudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBAgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZR9lZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnBhc3RlVgAAAAwAAAAFcHJlc3MBASRlYjZiOWMxMy1jMjdkLWJhMGYtMjMwMS00YzNhMzQ0OWFmNTABNHJlc291cmNlUGFjay5lZGl0b3IuY29weXBhc3RlLmtleUJpbmRpbmcucGFzdGUudGl0bGUBNnJlc291cmNlUGFjay5lZGl0b3IuY29weXBhc3RlLmtleUJpbmRpbmcucGFzdGUudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBBAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DkFjdGlvbkJhcjpEYXRhBmNyZWF0ZQH9AnsiYWN0aW9uSWQiOiIyMDJkOGViYy0yYjFlLTlhNGYtOTkzYS1jZGMzNmVjMWMzMTQiLCJjYXRlZ29yeSI6IkNvcmUiLCJlbmFibGVkIjp0cnVlLCJpY29uIjoiY29weUljb24iLCJpZCI6ImVkaXRvcjpjb3B5cGFzdGU6Y29weSIsImxhYmVsIjoicmVzb3VyY2VQYWNrLmVkaXRvci5jb3B5cGFzdGUuYWN0aW9uYmFyLmNvcHkudGl0bGUiLCJ0b29sdGlwRGVzY3JpcHRpb24iOiJyZXNvdXJjZVBhY2suZWRpdG9yLmNvcHlwYXN0ZS5hY3Rpb25iYXIuY29weS50b29sdGlwRGVzY3JpcHRpb24iLCJ0b29sdGlwVGl0bGUiOiJyZXNvdXJjZVBhY2suZWRpdG9yLmNvcHlwYXN0ZS5hY3Rpb25iYXIuY29weS50b29sdGlwIiwidmlzaWJsZSI6dHJ1ZX0KARVlZGl0b3I6Y29weXBhc3RlOmNvcHkAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAVh7ImFjdGlvbklkIjoiMjAyZDhlYmMtMmIxZS05YTRmLTk5M2EtY2RjMzZlYzFjMzE0IiwiY29udHJvbElkIjoiZWRpdG9yOmNvcHlwYXN0ZTpjb3B5In0KARVlZGl0b3I6Y29weXBhc3RlOmNvcHkAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DkFjdGlvbkJhcjpEYXRhBmNyZWF0ZQH9AnsiYWN0aW9uSWQiOiIzNzg2ZTgzZi05MzFlLTMzNTYtZDJhZS0xNTFlMjg1OTg0ZDYiLCJjYXRlZ29yeSI6IkNvcmUiLCJlbmFibGVkIjp0cnVlLCJpY29uIjoiY3V0SWNvbiIsImlkIjoiZWRpdG9yOmNvcHlwYXN0ZTpjdXQiLCJsYWJlbCI6InJlc291cmNlUGFjay5lZGl0b3IuY29weXBhc3RlLmFjdGlvbmJhci5jdXQudGl0bGUiLCJ0b29sdGlwRGVzY3JpcHRpb24iOiJyZXNvdXJjZVBhY2suZWRpdG9yLmNvcHlwYXN0ZS5hY3Rpb25iYXIuY3V0LnRvb2x0aXBEZXNjcmlwdGlvbiIsInRvb2x0aXBUaXRsZSI6InJlc291cmNlUGFjay5lZGl0b3IuY29weXBhc3RlLmFjdGlvbmJhci5jdXQudG9vbHRpcCIsInZpc2libGUiOnRydWV9CgEUZWRpdG9yOmNvcHlwYXN0ZTpjdXQAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAVd7ImFjdGlvbklkIjoiMzc4NmU4M2YtOTMxZS0zMzU2LWQyYWUtMTUxZTI4NTk4NGQ2IiwiY29udHJvbElkIjoiZWRpdG9yOmNvcHlwYXN0ZTpjdXQifQoBFGVkaXRvcjpjb3B5cGFzdGU6Y3V0AAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiMzc4NmU4M2YtOTMxZS0zMzU2LWQyYWUtMTUxZTI4NTk4NGQ2IiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiJlZGl0b3I6Y29weXBhc3RlOm1lbnU6Y3V0IiwibGFiZWwiOiJyZXNvdXJjZVBhY2suZWRpdG9yLmNvcHlwYXN0ZS5tZW51LmN1dC50aXRsZSIsInBhcmVudElkIjoiZWRpdG9yOm1lbnU6ZWRpdCIsInNvcnRJbmRleCI6MiwidG9vbHRpcCI6InJlc291cmNlUGFjay5lZGl0b3IuY29weXBhc3RlLm1lbnUuY3V0LnRvb2x0aXAiLCJ2aXNpYmxlIjp0cnVlfQoBGWVkaXRvcjpjb3B5cGFzdGU6bWVudTpjdXQAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAVx7ImFjdGlvbklkIjoiMzc4NmU4M2YtOTMxZS0zMzU2LWQyYWUtMTUxZTI4NTk4NGQ2IiwiY29udHJvbElkIjoiZWRpdG9yOmNvcHlwYXN0ZTptZW51OmN1dCJ9CgEZZWRpdG9yOmNvcHlwYXN0ZTptZW51OmN1dAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUBeXsiY2hpbGRyZW4iOlsiYmM3ODhhNTUtOTQ0Zi1hNzdmLWFlMzktZGYxYjFiYWRjOTcxIiwiZDgwMjc2N2ItZjI3YS1kYTNiLWQ1YzktOWQ2MzBmZDI5MWJiIiwiZWRpdG9yOmNvcHlwYXN0ZTptZW51OmN1dCJdfQoBEGVkaXRvcjptZW51OmVkaXQAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiMjAyZDhlYmMtMmIxZS05YTRmLTk5M2EtY2RjMzZlYzFjMzE0IiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiJlZGl0b3I6Y29weXBhc3RlOm1lbnU6Y29weSIsImxhYmVsIjoicmVzb3VyY2VQYWNrLmVkaXRvci5jb3B5cGFzdGUubWVudS5jb3B5LnRpdGxlIiwicGFyZW50SWQiOiJlZGl0b3I6bWVudTplZGl0Iiwic29ydEluZGV4IjozLCJ0b29sdGlwIjoicmVzb3VyY2VQYWNrLmVkaXRvci5jb3B5cGFzdGUubWVudS5jb3B5LnRvb2x0aXAiLCJ2aXNpYmxlIjp0cnVlfQoBGmVkaXRvcjpjb3B5cGFzdGU6bWVudTpjb3B5AAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAV17ImFjdGlvbklkIjoiMjAyZDhlYmMtMmIxZS05YTRmLTk5M2EtY2RjMzZlYzFjMzE0IiwiY29udHJvbElkIjoiZWRpdG9yOmNvcHlwYXN0ZTptZW51OmNvcHkifQoBGmVkaXRvcjpjb3B5cGFzdGU6bWVudTpjb3B5AAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUB/QF7ImNoaWxkcmVuIjpbImJjNzg4YTU1LTk0NGYtYTc3Zi1hZTM5LWRmMWIxYmFkYzk3MSIsImQ4MDI3NjdiLWYyN2EtZGEzYi1kNWM5LTlkNjMwZmQyOTFiYiIsImVkaXRvcjpjb3B5cGFzdGU6bWVudTpjdXQiLCJlZGl0b3I6Y29weXBhc3RlOm1lbnU6Y29weSJdfQoBEGVkaXRvcjptZW51OmVkaXQAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'Dk1vZGFsVG9vbDpEYXRhBmNyZWF0ZQH9BHsiYWN0aW9uSWQiOiJmNWU5MTA4Yi03ZTc3LTI2M2UtMTJkNS03N2FkYWU1OGJlMTAiLCJlbmFibGVkIjp0cnVlLCJpY29uIjoicGFjazovL3RleHR1cmVzL2VkaXRvci9QYXN0ZS5wbmc/ZmlsdGVyaW5nPXBvaW50IiwiaWQiOiJlZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldyIsImlucHV0Q29udGV4dElkIjoibW9kYWxUb29sQ29udGV4dElkOmVkaXRvcjptb2RhbFRvb2w6cGFzdGVQcmV2aWV3IiwidGl0bGUiOiJyZXNvdXJjZVBhY2suZWRpdG9yLnBhc3RlcHJldmlldy50b29sLnRpdGxlIiwidG9vbEdyb3VwSWQiOiJtaW5lY3JhZnQ6Y29yZSIsInRvb2x0aXAiOnsiZGVzY3JpcHRpb24iOnsiaWQiOiJyZXNvdXJjZVBhY2suZWRpdG9yLnBhc3RlcHJldmlldy50b29sLnRpcCIsInByb3BzIjpbIlt+KmlucHV0fCRpZD1lZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnBhc3RlcHJldmlld3wkZm9ybWF0PVsqaW5wdXRdfl0iLCJbfippbnB1dHwkaWQ9ZWRpdG9yOnBhc3RlUHJldmlld1Rvb2xLZXlCaW5kaW5nOnRvZ2dsZU1vZGV8JGZvcm1hdD1bKmlucHV0XX5dIl19LCJpbWFnZSI6InBhY2s6Ly90ZXh0dXJlcy9lZGl0b3IvUGFzdGVQcmV2aWV3LmdpZiJ9LCJ2aXNpYmxlIjp0cnVlfQoBHWVkaXRvcjptb2RhbFRvb2w6cGFzdGVQcmV2aWV3AAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWB7ImFjdGlvbklkIjoiZjVlOTEwOGItN2U3Ny0yNjNlLTEyZDUtNzdhZGFlNThiZTEwIiwiY29udHJvbElkIjoiZWRpdG9yOm1vZGFsVG9vbDpwYXN0ZVByZXZpZXcifQoBHWVkaXRvcjptb2RhbFRvb2w6cGFzdGVQcmV2aWV3AAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'Dk1vZGFsVG9vbDpEYXRhBnVwZGF0ZQEnIjc5YjE0NjFmLTJmOTctMTdhNS0wODA2LWI4MDA0MjZlNTliOSIKAR1lZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldwABBnBhbmVJZA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld0tlZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckZvcndhcmQmAAAAAQAAAAVwcmVzcwEBJGYxZjdmMDYxLTYxZGQtOTdkOS0wNWYwLTdhNjkwNDg0Y2U4MQFIcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JGb3J3YXJkLnRpdGxlAUpyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckZvcndhcmQudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQEAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld0hlZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckJhY2soAAAAAQAAAAVwcmVzcwEBJDA3NDk0ODdjLTVlYjMtMWY2MC0xMGU3LTM5YWY2YjY0YjY0NgFFcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JCYWNrLnRpdGxlAUdyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckJhY2sudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQIAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld0hlZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckxlZnQlAAAAAQAAAAVwcmVzcwEBJDI2YmJjMDUzLWM5M2MtODA5Yy0wYWY5LWVjZDZjYjJkOWE2YgFFcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JMZWZ0LnRpdGxlAUdyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckxlZnQudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQMAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld0llZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvclJpZ2h0JwAAAAEAAAAFcHJlc3MBASQ2OGVkZTgwOS03MmRiLTI5NDMtODZhMi1hZWIyYjY3ZmZiMDkBRnJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yUmlnaHQudGl0bGUBSHJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yUmlnaHQudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQQAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld0ZlZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvclVwIQAAAAEAAAAFcHJlc3MBASQ5YWYwNjE1Yy1lMDM2LWJiZWItYjRmMS1mYTU2ODlhOTc2NWUBQ3Jlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yVXAudGl0bGUBRXJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yVXAudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQUAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld0hlZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6bW92ZUN1cnNvckRvd24iAAAAAQAAAAVwcmVzcwEBJGEyZTZkZWI1LWQyYWYtYTU0OC00YTQyLTU5YTMyMmE4ZjhiNAFFcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JEb3duLnRpdGxlAUdyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckRvd24udG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQYAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld01lZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6dG9nZ2xlTW91c2VUcmFja2luZ1QAAAABAAAABXByZXNzAQEkZDgyNmIyODEtMzYwMC03NDRlLTVhNDctMWVlODU5OGIwMDJjAUpyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcudG9nZ2xlTW91c2VUcmFja2luZy50aXRsZQFMcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLnRvZ2dsZU1vdXNlVHJhY2tpbmcudG9vbHRpcAEVZWRpdG9yOmN1cnNvck1vdmVtZW50AQcAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MouseBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldyQ4ZmI0OGU5Zi03MjQwLTBlNWQtNzdmYS03N2UyZmUzMGVkYjIFd2hlZWw=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld09lZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6dG9nZ2xlQmxvY2tUYXJnZXRNb2RlQgAAAAEAAAAFcHJlc3MBASRmM2RjNDVjMy00MzE3LTk2NDUtZjY0OC0zNzY5Nzg2ZmMxOTUBTHJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy50b2dnbGVCbG9ja1RhcmdldE1vZGUudGl0bGUBTnJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy50b2dnbGVCbG9ja1RhcmdldE1vZGUudG9vbHRpcAEMZWRpdG9yOm1vZGVzAQAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::WidgetCreateGroupPayload',
        b64: 'BG5vbmUAACRlYzEzYzAzZC0yMWI2LTQ1NDktODlkZi0xMDU3ODQzYjE3MGIkZmYzMTE5ZGUtZDk2Mi00MzQwLWIyNDMtMWNlYTc3NDkzNjIyAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'ACNDbGlwYm9hcmRQcmV2aWV3Q29udHJvbDo6aW5pdGlhbGl6ZQAFZGVidWcGcGxheWVyAglFeHRlbnNpb24KQ29yZUVkaXRvcgdtZXNzYWdlAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld01lZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRVcCEAAAAMAAAABXByZXNzAQEkMDMwNDViNjAtYTc4ZS05MzFjLWFmNDMtNzNiOTVmYjBhZjQ3AUpyZXNvdXJjZVBhY2suZWRpdG9yLkNsaXBib2FyZFByZXZpZXdDb250cm9sLmtleWJpbmRpbmcubnVkZ2VPZmZzZXRVcC50aXRsZQFMcmVzb3VyY2VQYWNrLmVkaXRvci5DbGlwYm9hcmRQcmV2aWV3Q29udHJvbC5rZXliaW5kaW5nLm51ZGdlT2Zmc2V0VXAudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBCgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld09lZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXREb3duIgAAAAwAAAAFcHJlc3MBASRlZTVmOGRlZi1kYjI3LWI4NjMtMzFkNy1hNjRmYWJkZTRjNjgBTHJlc291cmNlUGFjay5lZGl0b3IuQ2xpcGJvYXJkUHJldmlld0NvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldERvd24udGl0bGUBTnJlc291cmNlUGFjay5lZGl0b3IuQ2xpcGJvYXJkUHJldmlld0NvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldERvd24udG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBCwAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld1JlZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRGb3J3YXJkJgAAAAwAAAAFcHJlc3MBASRhMzM5OGNkOC1lZGI5LWYzNzktZGYyYS1kMTA3ZWU2YjlmODIBT3Jlc291cmNlUGFjay5lZGl0b3IuQ2xpcGJvYXJkUHJldmlld0NvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEZvcndhcmQudGl0bGUBUXJlc291cmNlUGFjay5lZGl0b3IuQ2xpcGJvYXJkUHJldmlld0NvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEZvcndhcmQudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBBgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld09lZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRCYWNrKAAAAAwAAAAFcHJlc3MBASQ4ZjE5OWE1MC0wM2NlLTYwMjgtMjYzNC0xNGY5NTk1Y2U1NTYBTHJlc291cmNlUGFjay5lZGl0b3IuQ2xpcGJvYXJkUHJldmlld0NvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEJhY2sudGl0bGUBTnJlc291cmNlUGFjay5lZGl0b3IuQ2xpcGJvYXJkUHJldmlld0NvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldEJhY2sudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBBwAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld09lZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRMZWZ0JQAAAAwAAAAFcHJlc3MBASRkNWFhMTU2NS0zZjQxLTk1NzMtMTFjYS1iYTA2MzQ2MzM3ODEBTHJlc291cmNlUGFjay5lZGl0b3IuQ2xpcGJvYXJkUHJldmlld0NvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldExlZnQudGl0bGUBTnJlc291cmNlUGFjay5lZGl0b3IuQ2xpcGJvYXJkUHJldmlld0NvbnRyb2wua2V5YmluZGluZy5udWRnZU9mZnNldExlZnQudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBCAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld1BlZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6bnVkZ2VPZmZzZXRSaWdodCcAAAAMAAAABXByZXNzAQEkN2JjYzZhYzEtMzRjOC02ZGJhLTQxMjAtZDQxODA3ZjhlOWJkAU1yZXNvdXJjZVBhY2suZWRpdG9yLkNsaXBib2FyZFByZXZpZXdDb250cm9sLmtleWJpbmRpbmcubnVkZ2VPZmZzZXRSaWdodC50aXRsZQFPcmVzb3VyY2VQYWNrLmVkaXRvci5DbGlwYm9hcmRQcmV2aWV3Q29udHJvbC5rZXliaW5kaW5nLm51ZGdlT2Zmc2V0UmlnaHQudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBCQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld1FlZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6bW92ZU9yaWdpbkZvcndhcmQmAAAABAAAAAVwcmVzcwEBJDcwNTAyZTkyLTQyODItMTBmOC1hYmNkLTkyZDg5NTExOTU3MAFOcmVzb3VyY2VQYWNrLmVkaXRvci5DbGlwYm9hcmRQcmV2aWV3Q29udHJvbC5rZXliaW5kaW5nLm1vdmVPcmlnaW5Gb3J3YXJkLnRpdGxlAVByZXNvdXJjZVBhY2suZWRpdG9yLkNsaXBib2FyZFByZXZpZXdDb250cm9sLmtleWJpbmRpbmcubW92ZU9yaWdpbkZvcndhcmQudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBAAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld05lZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6bW92ZU9yaWdpbkJhY2soAAAABAAAAAVwcmVzcwEBJDFkNDFlODVmLTdlNTctN2UxYS0xZTUyLWQ5NDg2YjY1NzUxYwFLcmVzb3VyY2VQYWNrLmVkaXRvci5DbGlwYm9hcmRQcmV2aWV3Q29udHJvbC5rZXliaW5kaW5nLm1vdmVPcmlnaW5CYWNrLnRpdGxlAU1yZXNvdXJjZVBhY2suZWRpdG9yLkNsaXBib2FyZFByZXZpZXdDb250cm9sLmtleWJpbmRpbmcubW92ZU9yaWdpbkJhY2sudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBAQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld05lZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6bW92ZU9yaWdpbkxlZnQlAAAABAAAAAVwcmVzcwEBJDRhMDUzOTZiLTc0MjItNjVlMi1hMjg4LTkyMmZkZTU3YTI5ZAFLcmVzb3VyY2VQYWNrLmVkaXRvci5DbGlwYm9hcmRQcmV2aWV3Q29udHJvbC5rZXliaW5kaW5nLm1vdmVPcmlnaW5MZWZ0LnRpdGxlAU1yZXNvdXJjZVBhY2suZWRpdG9yLkNsaXBib2FyZFByZXZpZXdDb250cm9sLmtleWJpbmRpbmcubW92ZU9yaWdpbkxlZnQudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBAgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld09lZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6bW92ZU9yaWdpblJpZ2h0JwAAAAQAAAAFcHJlc3MBASRjNWI3MjkyMi1hNjM4LWJkN2ItNDA4NC0zYTliODY5Yjk5M2EBTHJlc291cmNlUGFjay5lZGl0b3IuQ2xpcGJvYXJkUHJldmlld0NvbnRyb2wua2V5YmluZGluZy5tb3ZlT3JpZ2luUmlnaHQudGl0bGUBTnJlc291cmNlUGFjay5lZGl0b3IuQ2xpcGJvYXJkUHJldmlld0NvbnRyb2wua2V5YmluZGluZy5tb3ZlT3JpZ2luUmlnaHQudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBAwAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld0xlZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6bW92ZU9yaWdpblVwIQAAAAQAAAAFcHJlc3MBASQ0ZGZlYzI1Zi03ODkxLTBmYTgtYjgxMC04Y2YxYmNkODVhNTEBSXJlc291cmNlUGFjay5lZGl0b3IuQ2xpcGJvYXJkUHJldmlld0NvbnRyb2wua2V5YmluZGluZy5tb3ZlT3JpZ2luVXAudGl0bGUBS3Jlc291cmNlUGFjay5lZGl0b3IuQ2xpcGJvYXJkUHJldmlld0NvbnRyb2wua2V5YmluZGluZy5tb3ZlT3JpZ2luVXAudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBBAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld05lZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6bW92ZU9yaWdpbkRvd24iAAAABAAAAAVwcmVzcwEBJGQ2MzVhZWYwLTdiOTMtZTIwMC0yODhlLTNjMzNkMTYzYjIxNwFLcmVzb3VyY2VQYWNrLmVkaXRvci5DbGlwYm9hcmRQcmV2aWV3Q29udHJvbC5rZXliaW5kaW5nLm1vdmVPcmlnaW5Eb3duLnRpdGxlAU1yZXNvdXJjZVBhY2suZWRpdG9yLkNsaXBib2FyZFByZXZpZXdDb250cm9sLmtleWJpbmRpbmcubW92ZU9yaWdpbkRvd24udG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBBQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld09lZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6cm90YXRlQ2xvY2tXaXNlUgAAAAEAAAAFcHJlc3MBASRhYWNmOTljYi1hNDI0LWM2MDEtMDQxMS1jODA2NWNmYjdkZjMBTHJlc291cmNlUGFjay5lZGl0b3IuQ2xpcGJvYXJkUHJldmlld0NvbnRyb2wua2V5YmluZGluZy5yb3RhdGVDbG9ja1dpc2UudGl0bGUBTnJlc291cmNlUGFjay5lZGl0b3IuQ2xpcGJvYXJkUHJldmlld0NvbnRyb2wua2V5YmluZGluZy5yb3RhdGVDbG9ja1dpc2UudG9vbHRpcAEfZWRpdG9yOnBhc3RlUHJldmlld01hbmlwdWxhdGlvbgEAAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld1ZlZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6cm90YXRlQ291bnRlckNsb2NrV2lzZVIAAAAIAAAABXByZXNzAQEkM2M1ZjIwYTQtZmRhMS1jY2RjLTJkYjAtNDRjMDhjY2VkZTVhAVNyZXNvdXJjZVBhY2suZWRpdG9yLkNsaXBib2FyZFByZXZpZXdDb250cm9sLmtleWJpbmRpbmcucm90YXRlQ291bnRlckNsb2NrV2lzZS50aXRsZQFVcmVzb3VyY2VQYWNrLmVkaXRvci5DbGlwYm9hcmRQcmV2aWV3Q29udHJvbC5rZXliaW5kaW5nLnJvdGF0ZUNvdW50ZXJDbG9ja1dpc2UudG9vbHRpcAEfZWRpdG9yOnBhc3RlUHJldmlld01hbmlwdWxhdGlvbgEBAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld01lZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6dG9nZ2xlTWlycm9yWFgAAAAMAAAABXByZXNzAQEkNGJkNDcxMWUtNTVhYS03NGM1LTkzMzktNjgyM2JkMWIxYjM0AUpyZXNvdXJjZVBhY2suZWRpdG9yLkNsaXBib2FyZFByZXZpZXdDb250cm9sLmtleWJpbmRpbmcudG9nZ2xlTWlycm9yWC50aXRsZQFMcmVzb3VyY2VQYWNrLmVkaXRvci5DbGlwYm9hcmRQcmV2aWV3Q29udHJvbC5rZXliaW5kaW5nLnRvZ2dsZU1pcnJvclgudG9vbHRpcAEfZWRpdG9yOnBhc3RlUHJldmlld01hbmlwdWxhdGlvbgECAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld01lZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzpDbGlwYm9hcmRQcmV2aWV3Q29udHJvbEtleWJpbmRpbmc6dG9nZ2xlTWlycm9yWloAAAAMAAAABXByZXNzAQEkZTgwNTg4YWMtNWEzNi02YTRlLWVjNjAtOWE5MDc0NTExYWQwAUpyZXNvdXJjZVBhY2suZWRpdG9yLkNsaXBib2FyZFByZXZpZXdDb250cm9sLmtleWJpbmRpbmcudG9nZ2xlTWlycm9yWi50aXRsZQFMcmVzb3VyY2VQYWNrLmVkaXRvci5DbGlwYm9hcmRQcmV2aWV3Q29udHJvbC5rZXliaW5kaW5nLnRvZ2dsZU1pcnJvcloudG9vbHRpcAEfZWRpdG9yOnBhc3RlUHJldmlld01hbmlwdWxhdGlvbgEEAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MouseBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldyQwMTMwZjUyMy0wMjYxLTQyZDItM2VhYi02ZDkxYmQ4ZGY1NTEGYnV0dG9u',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzVlZGl0b3I6cGFzdGVQcmV2aWV3VG9vbEtleUJpbmRpbmc6cGFzdGVBdEN1cnNvci5FbnRlcg0AAAABAAAABXByZXNzAQEkYTU1NDdlNTktZDdlZi02ZmJlLTBiM2ItNmJlM2IwNzJlODBlAT9yZXNvdXJjZVBhY2suZWRpdG9yLnBhc3RlcHJldmlldy5rZXlCaW5kaW5nLnBhc3RlQXRDdXJzb3IudGl0bGUBQXJlc291cmNlUGFjay5lZGl0b3IucGFzdGVwcmV2aWV3LmtleUJpbmRpbmcucGFzdGVBdEN1cnNvci50b29sdGlwAQxlZGl0b3I6cGFzdGUBAAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldzZlZGl0b3I6cGFzdGVQcmV2aWV3VG9vbEtleUJpbmRpbmc6cGFzdGVBdEN1cnNvci5DdHJsLlZWAAAABAAAAAVwcmVzcwEBJGE1NTQ3ZTU5LWQ3ZWYtNmZiZS0wYjNiLTZiZTNiMDcyZTgwZQE/cmVzb3VyY2VQYWNrLmVkaXRvci5wYXN0ZXByZXZpZXcua2V5QmluZGluZy5wYXN0ZUF0Q3Vyc29yLnRpdGxlAUFyZXNvdXJjZVBhY2suZWRpdG9yLnBhc3RlcHJldmlldy5rZXlCaW5kaW5nLnBhc3RlQXRDdXJzb3IudG9vbHRpcAEMZWRpdG9yOnBhc3RlAQEAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZSZlZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnBhc3RlcHJldmlld1YAAAAEAAAABXByZXNzAQEkZjVlOTEwOGItN2U3Ny0yNjNlLTEyZDUtNzdhZGFlNThiZTEwAT5yZXNvdXJjZVBhY2suZWRpdG9yLnBhc3RlcHJldmlldy5rZXlCaW5kaW5nLnBhc3RlcHJldmlldy50aXRsZQFAcmVzb3VyY2VQYWNrLmVkaXRvci5wYXN0ZXByZXZpZXcua2V5QmluZGluZy5wYXN0ZXByZXZpZXcudG9vbHRpcAEVZWRpdG9yOnRvb2xBY3RpdmF0aW9uAQMAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldyxlZGl0b3I6cGFzdGVQcmV2aWV3VG9vbEtleUJpbmRpbmc6dG9nZ2xlTW9kZU0AAAABAAAABXByZXNzAQEkMzRiODE5NDYtNzNhZi03ZDhmLWNjZjctNjVlMDhkNmM0MTZhATxyZXNvdXJjZVBhY2suZWRpdG9yLnBhc3RlcHJldmlldy5rZXlCaW5kaW5nLnRvZ2dsZU1vZGUudGl0bGUBPnJlc291cmNlUGFjay5lZGl0b3IucGFzdGVwcmV2aWV3LmtleUJpbmRpbmcudG9nZ2xlTW9kZS50b29sdGlwAQxlZGl0b3I6bW9kZXMBAgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldy5lZGl0b3I6cGFzdGVQcmV2aWV3VG9vbEtleUJpbmRpbmc6Y2xlYXJQcmV2aWV3RAAAAAQAAAAFcHJlc3MBASQwNTk1ZDgxZi1hOGExLTU1N2QtYjViZS0yMTk2MmQ1MGU4MzMBPnJlc291cmNlUGFjay5lZGl0b3IucGFzdGVwcmV2aWV3LmtleUJpbmRpbmcuY2xlYXJQcmV2aWV3LnRpdGxlAUByZXNvdXJjZVBhY2suZWRpdG9yLnBhc3RlcHJldmlldy5rZXlCaW5kaW5nLmNsZWFyUHJldmlldy50b29sdGlwAQ5lZGl0b3I6Z2VuZXJhbAENAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'MG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlldyQxNjJmN2M0Yy0yYmFmLWU4MzItMmZmZC02OTllNDk3M2Y4NzMbAAAAAQAAAAVwcmVzcwABJDA1OTVkODFmLWE4YTEtNTU3ZC1iNWJlLTIxOTYyZDUwZTgzMwAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiOTRiMGFlM2QtNDg0YS1hYWNiLTEyZTktYTU5ZWM2MzAxYjIyIiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiIzNDA3NDRmYi01MGY3LTNiNmEtMGY2ZC1lODk0MmQ3ZWEwOTkiLCJsYWJlbCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci5lZGl0LmRlbGV0ZSIsInBhcmVudElkIjoiZWRpdG9yOm1lbnU6ZWRpdCIsInNvcnRJbmRleCI6NCwidG9vbHRpcCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci5lZGl0LmRlbGV0ZS50b29sdGlwIiwidmlzaWJsZSI6dHJ1ZX0KASQzNDA3NDRmYi01MGY3LTNiNmEtMGY2ZC1lODk0MmQ3ZWEwOTkAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiOTRiMGFlM2QtNDg0YS1hYWNiLTEyZTktYTU5ZWM2MzAxYjIyIiwiY29udHJvbElkIjoiMzQwNzQ0ZmItNTBmNy0zYjZhLTBmNmQtZTg5NDJkN2VhMDk5In0KASQzNDA3NDRmYi01MGY3LTNiNmEtMGY2ZC1lODk0MmQ3ZWEwOTkAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUB/QF7ImNoaWxkcmVuIjpbImJjNzg4YTU1LTk0NGYtYTc3Zi1hZTM5LWRmMWIxYmFkYzk3MSIsImQ4MDI3NjdiLWYyN2EtZGEzYi1kNWM5LTlkNjMwZmQyOTFiYiIsImVkaXRvcjpjb3B5cGFzdGU6bWVudTpjdXQiLCJlZGl0b3I6Y29weXBhc3RlOm1lbnU6Y29weSIsIjM0MDc0NGZiLTUwZjctM2I2YS0wZjZkLWU4OTQyZDdlYTA5OSJdfQoBEGVkaXRvcjptZW51OmVkaXQAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'DWdsb2JhbC5lZGl0b3IgZWRpdG9yOnRvb2xNb2RlS2V5QmluZGluZzpkZWxldGUuAAAAAQAAAAVwcmVzcwEBJDk0YjBhZTNkLTQ4NGEtYWFjYi0xMmU5LWE1OWVjNjMwMWIyMgErcmVzb3VyY2VQYWNrLmVkaXRvci5kZWxldGUua2V5QmluZGluZy50aXRsZQEtcmVzb3VyY2VQYWNrLmVkaXRvci5kZWxldGUua2V5QmluZGluZy50b29sdGlwAQ5lZGl0b3I6Z2VuZXJhbAEFAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiNGQyZjZhOTktNTljMi1jYWNhLTBjMzktZmFjOWZkODZlNTc3IiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiI1MjM0OTc0Yy04ZjhjLTI1MDItY2VjZS01Zjk5ZjgyYWJhYmMiLCJsYWJlbCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci5lZGl0LmRlc2VsZWN0IiwicGFyZW50SWQiOiJlZGl0b3I6bWVudTplZGl0Iiwic29ydEluZGV4Ijo1LCJ0b29sdGlwIjoicmVzb3VyY2VQYWNrLmVkaXRvci5tZW51QmFyLmVkaXQuZGVzZWxlY3QudG9vbHRpcCIsInZpc2libGUiOnRydWV9CgEkNTIzNDk3NGMtOGY4Yy0yNTAyLWNlY2UtNWY5OWY4MmFiYWJjAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiNGQyZjZhOTktNTljMi1jYWNhLTBjMzktZmFjOWZkODZlNTc3IiwiY29udHJvbElkIjoiNTIzNDk3NGMtOGY4Yy0yNTAyLWNlY2UtNWY5OWY4MmFiYWJjIn0KASQ1MjM0OTc0Yy04ZjhjLTI1MDItY2VjZS01Zjk5ZjgyYWJhYmMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUB/QF7ImNoaWxkcmVuIjpbImJjNzg4YTU1LTk0NGYtYTc3Zi1hZTM5LWRmMWIxYmFkYzk3MSIsImQ4MDI3NjdiLWYyN2EtZGEzYi1kNWM5LTlkNjMwZmQyOTFiYiIsImVkaXRvcjpjb3B5cGFzdGU6bWVudTpjdXQiLCJlZGl0b3I6Y29weXBhc3RlOm1lbnU6Y29weSIsIjM0MDc0NGZiLTUwZjctM2I2YS0wZjZkLWU4OTQyZDdlYTA5OSIsIjUyMzQ5NzRjLThmOGMtMjUwMi1jZWNlLTVmOTlmODJhYmFiYyJdfQoBEGVkaXRvcjptZW51OmVkaXQAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiOGQxZDFkYzAtN2MyNi02NmY3LWNiZmItZTQyNDhjMGJkMTQxIiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiJjYmZmM2NhZC0zMGFhLTU1YzUtNzNkMi05YTI4N2M0OTM4NTIiLCJsYWJlbCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci5lZGl0LnF1aWNrRmlsbCIsInBhcmVudElkIjoiZWRpdG9yOm1lbnU6ZWRpdCIsInNvcnRJbmRleCI6NiwidG9vbHRpcCI6InJlc291cmNlUGFjay5lZGl0b3IubWVudUJhci5lZGl0LnF1aWNrRmlsbC50b29sdGlwIiwidmlzaWJsZSI6dHJ1ZX0KASRjYmZmM2NhZC0zMGFhLTU1YzUtNzNkMi05YTI4N2M0OTM4NTIAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiOGQxZDFkYzAtN2MyNi02NmY3LWNiZmItZTQyNDhjMGJkMTQxIiwiY29udHJvbElkIjoiY2JmZjNjYWQtMzBhYS01NWM1LTczZDItOWEyODdjNDkzODUyIn0KASRjYmZmM2NhZC0zMGFhLTU1YzUtNzNkMi05YTI4N2M0OTM4NTIAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUB/QJ7ImNoaWxkcmVuIjpbImJjNzg4YTU1LTk0NGYtYTc3Zi1hZTM5LWRmMWIxYmFkYzk3MSIsImQ4MDI3NjdiLWYyN2EtZGEzYi1kNWM5LTlkNjMwZmQyOTFiYiIsImVkaXRvcjpjb3B5cGFzdGU6bWVudTpjdXQiLCJlZGl0b3I6Y29weXBhc3RlOm1lbnU6Y29weSIsIjM0MDc0NGZiLTUwZjctM2I2YS0wZjZkLWU4OTQyZDdlYTA5OSIsIjUyMzQ5NzRjLThmOGMtMjUwMi1jZWNlLTVmOTlmODJhYmFiYyIsImNiZmYzY2FkLTMwYWEtNTVjNS03M2QyLTlhMjg3YzQ5Mzg1MiJdfQoBEGVkaXRvcjptZW51OmVkaXQAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'AB1Jbml0aWFsaXppbmcgTmF2aWdhdGlvbiBTdGFjawAFZGVidWcGcGxheWVyAglFeHRlbnNpb24KQ29yZUVkaXRvcgdtZXNzYWdlAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'ABFJbml0aWFsaXppbmcgTGluZQAFZGVidWcGcGxheWVyAglFeHRlbnNpb24KQ29yZUVkaXRvcgdtZXNzYWdlAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::WidgetCreateGroupPayload',
        b64: 'CG11bHRpcGxlAAEkZWMxM2MwM2QtMjFiNi00NTQ5LTg5ZGYtMTA1Nzg0M2IxNzBiJGZlZjgyZWYyLWUxNjEtNDE5NS05ZjVjLWRlODNiOGE0NWQxYQA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::WidgetCreateGroupPayload',
        b64: 'CG11bHRpcGxlAAEkZWMxM2MwM2QtMjFiNi00NTQ5LTg5ZGYtMTA1Nzg0M2IxNzBiJGUzMDk2MjMxLWZlYmMtNGE2OC1iMTAyLTQ5MDNkMThlNmFkMwA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::WidgetCreateWidgetPayload',
        b64: 'AAAAAAAAAEMAAAAAAAD9/f0+/f39Pv39/T79/f0+AQAAAP39/f0AAP39/f39/f39/UsAAP1D/f39SwRub25lJGVjMTNjMDNkLTIxYjYtNDU0OS04OWRmLTEwNTc4NDNiMTcwYiRlMzA5NjIzMS1mZWJjLTRhNjgtYjEwMi00OTAzZDE4ZTZhZDMBJDUzYjk1YjY2LWJjMjktNDQ3Zi04NGU3LWUyNjYzM2QyN2MzMA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::WidgetAddVolumeOutlineComponentPayload',
        b64: 'Zmb9PjMzcz97FG4//R4FPnsUbj8U/Uc//VH9PQAA/T8AAAAAAAAAAAAAAAAAAP0/Zmb9PjMzcz97FG4/Zmb9PgABBG5vbmUEbm9uZQAAAAAAAAAAAAAAAAAA/f0AAP39AAD9/QEAAP39/X/9/f1//f39fwAAAP0AAAD9AAAA/QAAAAAAAAAAJGFlZTEzZjNmLTcxNGItNGM4NS1hNTBkLTJkMDIyZDEyMDRjZgdvdXRsaW5lAAAAAAAAAAAAAAAAAQAkZWMxM2MwM2QtMjFiNi00NTQ5LTg5ZGYtMTA1Nzg0M2IxNzBiJGUzMDk2MjMxLWZlYmMtNGE2OC1iMTAyLTQ5MDNkMThlNmFkMwEkNTNiOTViNjYtYmMyOS00NDdmLTg0ZTctZTI2NjMzZDI3YzMw',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::WidgetComponentStateChangePayload',
        b64: 'JGFlZTEzZjNmLTcxNGItNGM4NS1hNTBkLTJkMDIyZDEyMDRjZgAAAAYNdm9sdW1lb3V0bGluZQAAAAABPQpXPzMzMz/9Uf09MzP9PgAAAAAAAAAkZWMxM2MwM2QtMjFiNi00NTQ5LTg5ZGYtMTA1Nzg0M2IxNzBiJGUzMDk2MjMxLWZlYmMtNGE2OC1iMTAyLTQ5MDNkMThlNmFkMwEkNTNiOTViNjYtYmMyOS00NDdmLTg0ZTctZTI2NjMzZDI3YzMw',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZSRlZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnRvZ2dsZUxpbmVMAAAABAAAAAVwcmVzcwEBJDkwMDcyNDNjLWQwNWItYTFiNC1hNjYxLWY4YjM2ZTkxMThlOAE9cmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLmtleUJpbmRpbmcudG9nZ2xlVG9vbC50aXRsZQE/cmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLmtleUJpbmRpbmcudG9nZ2xlVG9vbC50b29sdGlwARVlZGl0b3I6dG9vbEFjdGl2YXRpb24BBAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'Dk1vZGFsVG9vbDpEYXRhBmNyZWF0ZQH9A3siYWN0aW9uSWQiOiI5MDA3MjQzYy1kMDViLWExYjQtYTY2MS1mOGIzNmU5MTE4ZTgiLCJlbmFibGVkIjp0cnVlLCJpY29uIjoicGFjazovL3RleHR1cmVzL2VkaXRvci9MaW5lLnBuZz9maWx0ZXJpbmc9cG9pbnQiLCJpZCI6ImVkaXRvcjptb2RhbFRvb2w6bGluZSIsImlucHV0Q29udGV4dElkIjoibW9kYWxUb29sQ29udGV4dElkOmVkaXRvcjptb2RhbFRvb2w6bGluZSIsInRpdGxlIjoicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnRpdGxlIiwidG9vbEdyb3VwSWQiOiJtaW5lY3JhZnQ6Y29yZSIsInRvb2x0aXAiOnsiZGVzY3JpcHRpb24iOiJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUudG9vbHRpcCIsImltYWdlIjoicGFjazovL3RleHR1cmVzL2VkaXRvci9MaW5lVG9vbC5naWYifSwidmlzaWJsZSI6dHJ1ZX0KARVlZGl0b3I6bW9kYWxUb29sOmxpbmUAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAVh7ImFjdGlvbklkIjoiOTAwNzI0M2MtZDA1Yi1hMWI0LWE2NjEtZjhiMzZlOTExOGU4IiwiY29udHJvbElkIjoiZWRpdG9yOm1vZGFsVG9vbDpsaW5lIn0KARVlZGl0b3I6bW9kYWxUb29sOmxpbmUAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::PersistenceRequestGroupPayload',
        b64: 'JGMxODEwM2Y3LTdmMWEtNDEyNC04NjA4LTBiODFhNjAwMTg3MCNlZGl0b3I6aGlnaFByaW9yaXR5RmlsbENvbmZpcm1hdGlvbg1jbGllbnRwcm9qZWN0AQAAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUkZDIxMmExMWMtOGUzNi01NmFlLTFmNmQtMzkxY2QyM2E2MzQ4EQAAAA8AAAAFcHJlc3MAASRhYmJlMzAxNC1hNDQzLTVkMzktZDc1OC1hYjBmN2JlMzY3NmUAAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmVDZWRpdG9yOm1vZGFsVG9vbDpsaW5lOkN1cnNvck1vZGVDb250cm9sS2V5YmluZGluZzptb3ZlQ3Vyc29yRm9yd2FyZCYAAAABAAAABXByZXNzAQEkYjQ0NDcwMTctZTllOS03N2FmLTgzZjctOTc5NjQzYzM1NDAwAUhyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckZvcndhcmQudGl0bGUBSnJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yRm9yd2FyZC50b29sdGlwARVlZGl0b3I6Y3Vyc29yTW92ZW1lbnQBAQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmVAZWRpdG9yOm1vZGFsVG9vbDpsaW5lOkN1cnNvck1vZGVDb250cm9sS2V5YmluZGluZzptb3ZlQ3Vyc29yQmFjaygAAAABAAAABXByZXNzAQEkZDM1Zjg1ZGYtODAyNS1lZDA5LTI4N2MtYjhjZGY5ZTQzMGQxAUVyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckJhY2sudGl0bGUBR3Jlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yQmFjay50b29sdGlwARVlZGl0b3I6Y3Vyc29yTW92ZW1lbnQBAgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmVAZWRpdG9yOm1vZGFsVG9vbDpsaW5lOkN1cnNvck1vZGVDb250cm9sS2V5YmluZGluZzptb3ZlQ3Vyc29yTGVmdCUAAAABAAAABXByZXNzAQEkZTBiMzg5OTItMmY3ZC1jODQ3LTAwZmQtNjc1MTA3OWRhMWUzAUVyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckxlZnQudGl0bGUBR3Jlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yTGVmdC50b29sdGlwARVlZGl0b3I6Y3Vyc29yTW92ZW1lbnQBAwAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmVBZWRpdG9yOm1vZGFsVG9vbDpsaW5lOkN1cnNvck1vZGVDb250cm9sS2V5YmluZGluZzptb3ZlQ3Vyc29yUmlnaHQnAAAAAQAAAAVwcmVzcwEBJDgzNWRmYWMxLTFhYjktMjc4NS02YzA1LWNlNTYzMzhhY2RhYQFGcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JSaWdodC50aXRsZQFIcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JSaWdodC50b29sdGlwARVlZGl0b3I6Y3Vyc29yTW92ZW1lbnQBBAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmU+ZWRpdG9yOm1vZGFsVG9vbDpsaW5lOkN1cnNvck1vZGVDb250cm9sS2V5YmluZGluZzptb3ZlQ3Vyc29yVXAhAAAAAQAAAAVwcmVzcwEBJGFmNmM0Y2YwLWNiMTYtYjc0Mi03ZTgxLWM0OGFkNGNiYWRjOQFDcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JVcC50aXRsZQFFcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLm1vdmVDdXJzb3JVcC50b29sdGlwARVlZGl0b3I6Y3Vyc29yTW92ZW1lbnQBBQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmVAZWRpdG9yOm1vZGFsVG9vbDpsaW5lOkN1cnNvck1vZGVDb250cm9sS2V5YmluZGluZzptb3ZlQ3Vyc29yRG93biIAAAABAAAABXByZXNzAQEkN2EyMTM0MzQtNjNlOC0wZWE3LWNiZWYtMjdiZmE1NTcyNmZjAUVyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcubW92ZUN1cnNvckRvd24udGl0bGUBR3Jlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy5tb3ZlQ3Vyc29yRG93bi50b29sdGlwARVlZGl0b3I6Y3Vyc29yTW92ZW1lbnQBBgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmVFZWRpdG9yOm1vZGFsVG9vbDpsaW5lOkN1cnNvck1vZGVDb250cm9sS2V5YmluZGluZzp0b2dnbGVNb3VzZVRyYWNraW5nVAAAAAEAAAAFcHJlc3MBASQ2Y2FkYjZkNy1mMDYxLTg4NzUtYWE0Yi1kYTZkMzc0MjA1MjIBSnJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wua2V5YmluZGluZy50b2dnbGVNb3VzZVRyYWNraW5nLnRpdGxlAUxyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmtleWJpbmRpbmcudG9nZ2xlTW91c2VUcmFja2luZy50b29sdGlwARVlZGl0b3I6Y3Vyc29yTW92ZW1lbnQBBwAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MouseBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUkZDkxM2VmOTQtMzgxMC1iNDljLTMxNmUtOGZiN2YwYjM5NzFiBXdoZWVs',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmVHZWRpdG9yOm1vZGFsVG9vbDpsaW5lOkN1cnNvck1vZGVDb250cm9sS2V5YmluZGluZzp0b2dnbGVCbG9ja1RhcmdldE1vZGVCAAAAAQAAAAVwcmVzcwEBJDY5MThjYTM5LThiY2ItMjY2NC1iZjA5LTJkZDhjZjJhMjVmMgFMcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLnRvZ2dsZUJsb2NrVGFyZ2V0TW9kZS50aXRsZQFOcmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5rZXliaW5kaW5nLnRvZ2dsZUJsb2NrVGFyZ2V0TW9kZS50b29sdGlwAQxlZGl0b3I6bW9kZXMBAAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'Dk1vZGFsVG9vbDpEYXRhBnVwZGF0ZQEnIjg3MDQ5ZTQwLWZiZTEtYTgxNy0xNTc2LTg3NzY2ODMyYzhjZCIKARVlZGl0b3I6bW9kYWxUb29sOmxpbmUAAQZwYW5lSWQ=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MouseBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUkNjQ1ZDBjNWUtMzI2YS0yMDE3LTM0YzItNGQyYmU5YWZhY2Y1BmJ1dHRvbg==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUiZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzpjbGVhckFsbAgAAAAEAAAABXByZXNzAQEkNDEzNjExZDctYmIxMC1jZmYyLWI4NzYtNzRmZTQ3ZmU0ODY3ATtyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUua2V5QmluZGluZy5jbGVhckFsbC50aXRsZQE9cmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLmtleUJpbmRpbmcuY2xlYXJBbGwudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBAgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUnZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzpjbGVhclNlbGVjdGVkCAAAAAwAAAAFcHJlc3MBASQ0NjZjZDU2MC0yZWE4LTZiNWYtNmJkMi0yMDgxZGFhOTkyNzABQHJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5rZXlCaW5kaW5nLmNsZWFyU2VsZWN0ZWQudGl0bGUBQnJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5rZXlCaW5kaW5nLmNsZWFyU2VsZWN0ZWQudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBDAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUeZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzpmaWxsRgAAAAQAAAAFcHJlc3MBASQwZThhYjEwZC1mYjZiLWQ3ODYtYjNlYi1jYmNmMGJhOTMwODYBN3Jlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5rZXlCaW5kaW5nLmZpbGwudGl0bGUBOXJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5rZXlCaW5kaW5nLmZpbGwudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBAAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUjZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzp0b2dnbGVBbGxBAAAABAAAAAVwcmVzcwEBJDU0NGRiYWZjLWZhNjktZjYyYS1iZDE0LTEwMjE0Y2E4ZjE4OQE8cmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLmtleUJpbmRpbmcudG9nZ2xlQWxsLnRpdGxlAT5yZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUua2V5QmluZGluZy50b2dnbGVBbGwudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBCwAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUgZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzpkZWxldGUuAAAAAQAAAAVwcmVzcwEBJGJmOWE3M2FiLTRlMTQtNDljNi0zNjk4LTVhMTM2NDEyZDVmZgE5cmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLmtleUJpbmRpbmcuZGVsZXRlLnRpdGxlATtyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUua2V5QmluZGluZy5kZWxldGUudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBAQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUoZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzphZGRUb1NlbGVjdGlvblMAAAACAAAABXByZXNzAQEkMTgyMDVjMWUtN2ZiMS0zOTAyLTRlMDAtZWEwMmE5YjY3YWJmAUFyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUua2V5QmluZGluZy5hZGRUb1NlbGVjdGlvbi50aXRsZQFDcmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLmtleUJpbmRpbmcuYWRkVG9TZWxlY3Rpb24udG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBEQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUyZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzppbmNyZWFzZUhvcml6b250YWxXZWlnaHQnAAAACAAAAAVwcmVzcwEBJDZkY2M2ODZlLTA4NWYtOGQ2My0yZmI3LWNmOTYzYjIzNmJkYgFLcmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLmtleUJpbmRpbmcuaW5jcmVhc2VIb3Jpem9udGFsV2VpZ2h0LnRpdGxlAU1yZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUua2V5QmluZGluZy5pbmNyZWFzZUhvcml6b250YWxXZWlnaHQudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBDQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUyZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzpkZWNyZWFzZUhvcml6b250YWxXZWlnaHQlAAAACAAAAAVwcmVzcwEBJDRkMzgzOTI3LWNmOTUtZWVkZS1hZDE2LWYyMjVjNmM5ZmQwYgFLcmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLmtleUJpbmRpbmcuZGVjcmVhc2VIb3Jpem9udGFsV2VpZ2h0LnRpdGxlAU1yZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUua2V5QmluZGluZy5kZWNyZWFzZUhvcml6b250YWxXZWlnaHQudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBDgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUwZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzppbmNyZWFzZVZlcnRpY2FsV2VpZ2h0JgAAAAgAAAAFcHJlc3MBASQ3ZTg3YzMzZC1kNDZmLTBhYzMtNWJhZi00ZWFmMTJiYThjZjABSXJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5rZXlCaW5kaW5nLmluY3JlYXNlVmVydGljYWxXZWlnaHQudGl0bGUBS3Jlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5rZXlCaW5kaW5nLmluY3JlYXNlVmVydGljYWxXZWlnaHQudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBDwAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUwZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzpkZWNyZWFzZVZlcnRpY2FsV2VpZ2h0KAAAAAgAAAAFcHJlc3MBASRmZjAzZGQ5ZS01NDkyLTk1MDgtMTFhZC0xYzI1YTJkZmVmYTMBSXJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5rZXlCaW5kaW5nLmRlY3JlYXNlVmVydGljYWxXZWlnaHQudGl0bGUBS3Jlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5rZXlCaW5kaW5nLmRlY3JlYXNlVmVydGljYWxXZWlnaHQudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBEAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUgZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzptb3ZlVXAhAAAADAAAAAVwcmVzcwEBJDE3ZTY5NGM1LTMxZDUtNDBiNS1kNTBiLTVhZmNlNjBmMTY4YwE5cmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLmtleUJpbmRpbmcubW92ZVVwLnRpdGxlATtyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUua2V5QmluZGluZy5tb3ZlVXAudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBCAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUiZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzptb3ZlRG93biIAAAAMAAAABXByZXNzAQEkN2Q3ZGQwNjgtMTYxZi1lZmNjLTk3ZTAtN2QyZjlhYWM5MWY1ATtyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUua2V5QmluZGluZy5tb3ZlRG93bi50aXRsZQE9cmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLmtleUJpbmRpbmcubW92ZURvd24udG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBCQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUiZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzptb3ZlTGVmdCUAAAAMAAAABXByZXNzAQEkZTU3Nzc1NzktZGQ4YS1jMTc5LWViM2YtMTFiYmYxNGUzMGNmATtyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUua2V5QmluZGluZy5tb3ZlTGVmdC50aXRsZQE9cmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLmtleUJpbmRpbmcubW92ZUxlZnQudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBBgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUjZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzptb3ZlUmlnaHQnAAAADAAAAAVwcmVzcwEBJDk2MDA1M2ViLWQ3NzEtMTY0NS01YTZkLTljNThiYzAxNDYzMAE8cmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLmtleUJpbmRpbmcubW92ZVJpZ2h0LnRpdGxlAT5yZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUua2V5QmluZGluZy5tb3ZlUmlnaHQudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBBwAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUlZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzptb3ZlRm9yd2FyZCYAAAAMAAAABXByZXNzAQEkY2EwOTdkNWUtMGM2Ny1lNGNiLTBjYjEtMDc1NmQyNzU3NWM1AT5yZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUua2V5QmluZGluZy5tb3ZlRm9yd2FyZC50aXRsZQFAcmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLmtleUJpbmRpbmcubW92ZUZvcndhcmQudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBBAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUiZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzptb3ZlQmFjaygAAAAMAAAABXByZXNzAQEkMDJkZmIzMzUtM2M5Zi1lZjEyLWQ1ZWYtZDQ1MmVlMjI2NDZlATtyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUua2V5QmluZGluZy5tb3ZlQmFjay50aXRsZQE9cmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLmtleUJpbmRpbmcubW92ZUJhY2sudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBBQAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KG1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmxpbmUgZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzpzZWxlY3QNAAAAAQAAAAVwcmVzcwEBJDMxYzYzMjk3LTczMWEtZDEyZi1iNjU2LTY0ZDhjZmFmNWEyNwE5cmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLmtleUJpbmRpbmcuc2VsZWN0LnRpdGxlATtyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUua2V5QmluZGluZy5zZWxlY3QudG9vbHRpcAEOZWRpdG9yOmdlbmVyYWwBCgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::WidgetCreateGroupPayload',
        b64: 'CG11bHRpcGxlAAEkZWMxM2MwM2QtMjFiNi00NTQ5LTg5ZGYtMTA1Nzg0M2IxNzBiJGE0NGQzZjdmLTdhMDItNDRhMC1hZDFkLTdkMDZjMzNmNzg4NgA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZRtlZGl0b3JDb3JlOnJ1bGVyOnRvZ2dsZVRvb2xSAAAADAAAAAVwcmVzcwEBJGFjNWQzMzcwLTM3YmUtYzRmNi02ZjVkLWRlMTJkNTIwZWFmOQFCcmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ydWxlclRvb2wua2V5QmluZGluZy50b2dnbGVUb29sLmxhYmVsAURyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLnJ1bGVyVG9vbC5rZXlCaW5kaW5nLnRvZ2dsZVRvb2wudG9vbHRpcAEVZWRpdG9yOnRvb2xBY3RpdmF0aW9uAQUAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'Dk1vZGFsVG9vbDpEYXRhBmNyZWF0ZQH9A3siYWN0aW9uSWQiOiJhYzVkMzM3MC0zN2JlLWM0ZjYtNmY1ZC1kZTEyZDUyMGVhZjkiLCJlbmFibGVkIjp0cnVlLCJpY29uIjoicGFjazovL3RleHR1cmVzL2VkaXRvci9SdWxlci5wbmc/ZmlsdGVyaW5nPXBvaW50IiwiaWQiOiJlZGl0b3I6bW9kYWxUb29sOnJ1bGVyIiwiaW5wdXRDb250ZXh0SWQiOiJtb2RhbFRvb2xDb250ZXh0SWQ6ZWRpdG9yOm1vZGFsVG9vbDpydWxlciIsInRpdGxlIjoicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ydWxlclRvb2wudGl0bGUiLCJ0b29sR3JvdXBJZCI6Im1pbmVjcmFmdDpjb3JlIiwidG9vbHRpcCI6eyJkZXNjcmlwdGlvbiI6InJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwucnVsZXJUb29sLnRvb2x0aXAuZGVzY3JpcHRpb24iLCJpbWFnZSI6InBhY2s6Ly90ZXh0dXJlcy9lZGl0b3IvUnVsZXIuZ2lmIn0sInZpc2libGUiOnRydWV9CgEWZWRpdG9yOm1vZGFsVG9vbDpydWxlcgAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAVl7ImFjdGlvbklkIjoiYWM1ZDMzNzAtMzdiZS1jNGY2LTZmNWQtZGUxMmQ1MjBlYWY5IiwiY29udHJvbElkIjoiZWRpdG9yOm1vZGFsVG9vbDpydWxlciJ9CgEWZWRpdG9yOm1vZGFsVG9vbDpydWxlcgAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MouseBindingRegisterPayload',
        b64: 'KW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnJ1bGVyJDk5M2NjYjE4LWY5MjUtNDhhZS0wOGQ0LTE1YTYxNDBiZTJhNQZidXR0b24=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnJ1bGVyIGVkaXRvcjpydWxlclRvb2w6dG9nZ2xlU2VsZWN0QWxsQQAAAAQAAAAFcHJlc3MBASQ5MDA2NWRlYy0wNDJlLWNmMjYtMjIzNy1jOGVhZWFmNTY4NGEBQXJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwucnVsZXJUb29sLmtleUJpbmRpbmcuc2VsZWN0QWxsLmxhYmVsAUNyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLnJ1bGVyVG9vbC5rZXlCaW5kaW5nLnNlbGVjdEFsbC50b29sdGlwAQ5lZGl0b3I6Z2VuZXJhbAEAAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnJ1bGVyIGVkaXRvcjpydWxlclRvb2w6ZGVsZXRlUnVsZXJMaW5lLgAAAAEAAAAFcHJlc3MBASRhMmMzNDE1OC0xMzc4LTJiZTUtMWMwYS1jNjA1MTFlMWI3NzEBR3Jlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwucnVsZXJUb29sLmtleUJpbmRpbmcuZGVsZXRlUnVsZXJMaW5lLmxhYmVsAUlyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLnJ1bGVyVG9vbC5rZXlCaW5kaW5nLmRlbGV0ZVJ1bGVyTGluZS50b29sdGlwAQ5lZGl0b3I6Z2VuZXJhbAEBAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnJ1bGVyHGVkaXRvcjpydWxlclRvb2w6dG9nZ2xlWEF4aXNYAAAADAAAAAVwcmVzcwEBJGI2N2UwNWI1LTUyMDctYTA2ZC1lYjBlLTQ4NDIxYzc1NGMxZgFHcmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ydWxlclRvb2wua2V5QmluZGluZy50b2dnbGVYQXhpc0xvY2subGFiZWwBSXJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwucnVsZXJUb29sLmtleUJpbmRpbmcudG9nZ2xlWEF4aXNMb2NrLnRvb2x0aXABDmVkaXRvcjpnZW5lcmFsAQIAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnJ1bGVyHGVkaXRvcjpydWxlclRvb2w6dG9nZ2xlWUF4aXNZAAAADAAAAAVwcmVzcwEBJGIxOWZiMWJjLTllN2UtYTkxYy05YzM2LTk1ZGZiZTlhOWM2MwFHcmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ydWxlclRvb2wua2V5QmluZGluZy50b2dnbGVZQXhpc0xvY2subGFiZWwBSXJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwucnVsZXJUb29sLmtleUJpbmRpbmcudG9nZ2xlWUF4aXNMb2NrLnRvb2x0aXABDmVkaXRvcjpnZW5lcmFsAQMAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'KW1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOnJ1bGVyHGVkaXRvcjpydWxlclRvb2w6dG9nZ2xlWkF4aXNaAAAADAAAAAVwcmVzcwEBJDUyOGNkYzM4LTQzNTUtMjE3MC1jNGY5LWU0MzNhZjI5MTAwZgFHcmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ydWxlclRvb2wua2V5QmluZGluZy50b2dnbGVaQXhpc0xvY2subGFiZWwBSXJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwucnVsZXJUb29sLmtleUJpbmRpbmcudG9nZ2xlWkF4aXNMb2NrLnRvb2x0aXABDmVkaXRvcjpnZW5lcmFsAQQAAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'Dk1vZGFsVG9vbDpEYXRhBnVwZGF0ZQEnImI1ZmNhYTZhLTE2YmEtNjRmZC0yNjk4LTE5MTQ1ODFjZTc4YiIKARZlZGl0b3I6bW9kYWxUb29sOnJ1bGVyAAEGcGFuZUlk',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'ADpJbml0aWFsaXppbmcgZXh0ZW5zaW9uIFtDb3JlRWRpdG9yXSBmb3IgcGxheWVyIFtFZGl0b3JCb3RdAAVkZWJ1ZwZwbGF5ZXICCUV4dGVuc2lvbgpDb3JlRWRpdG9yB21lc3NhZ2UA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiYWM1MWM2NjYtZDk1ZS04MmNmLTFmNzMtMjk3OGY0ZTk1NmYxIiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiJlZGl0b3I6bWVudUl0ZW06d29ybGQ6bmF2aWdhdGlvbiIsImxhYmVsIjoicmVzb3VyY2VQYWNrLmVkaXRvci5nb1RvTWFyay50aXRsZSIsInBhcmVudElkIjoiZWRpdG9yOm1lbnU6d29ybGRPcHRpb25zIiwic29ydEluZGV4IjoxLCJ0b29sdGlwIjoicmVzb3VyY2VQYWNrLmVkaXRvci5nb1RvTWFyay5tZW51VG9vbHRpcCIsInZpc2libGUiOnRydWV9CgEgZWRpdG9yOm1lbnVJdGVtOndvcmxkOm5hdmlnYXRpb24AAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWN7ImFjdGlvbklkIjoiYWM1MWM2NjYtZDk1ZS04MmNmLTFmNzMtMjk3OGY0ZTk1NmYxIiwiY29udHJvbElkIjoiZWRpdG9yOm1lbnVJdGVtOndvcmxkOm5hdmlnYXRpb24ifQoBIGVkaXRvcjptZW51SXRlbTp3b3JsZDpuYXZpZ2F0aW9uAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUBWXsiY2hpbGRyZW4iOlsiODdmODdhN2UtMDAzZi1mYTM2LWU5MTQtM2ZmYWM0MmE5N2Q2IiwiZWRpdG9yOm1lbnVJdGVtOndvcmxkOm5hdmlnYXRpb24iXX0KARhlZGl0b3I6bWVudTp3b3JsZE9wdGlvbnMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'ACpObyBzdG9yZWQgbG9jYXRpb25zIGZvdW5kIGluIHdvcmxkIHN0b3JhZ2UABGluZm8GcGxheWVyAglFeHRlbnNpb24KQ29yZUVkaXRvcgdtZXNzYWdlAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MinimapActiveStatusPayload',
        b64: 'JGY0ZDc2YmViLWE1OTAtNDY4Ni05YTM2LTZkYmUwMzBlYmY0ZQEA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MinimapMapSizePayload',
        b64: 'JGY0ZDc2YmViLWE1OTAtNDY4Ni05YTM2LTZkYmUwMzBlYmY0ZUAAAABAAAAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MinimapViewTypePayload',
        b64: 'JGY0ZDc2YmViLWE1OTAtNDY4Ni05YTM2LTZkYmUwMzBlYmY0ZQlibG9ja3ZpZXc=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MinimapYLevelPayload',
        b64: 'JGY0ZDc2YmViLWE1OTAtNDY4Ni05YTM2LTZkYmUwMzBlYmY0Zf39/X8=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MinimapTrackingModePayload',
        b64: 'JGY0ZDc2YmViLWE1OTAtNDY4Ni05YTM2LTZkYmUwMzBlYmY0ZQxmb2xsb3dwbGF5ZXI=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MinimapTrackingModePayload',
        b64: 'JGY0ZDc2YmViLWE1OTAtNDY4Ni05YTM2LTZkYmUwMzBlYmY0ZQxmb2xsb3dwbGF5ZXI=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MinimapYLevelPayload',
        b64: 'JGY0ZDc2YmViLWE1OTAtNDY4Ni05YTM2LTZkYmUwMzBlYmY0ZUABAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZSllZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOm5hdmlnYXRpb25QYW5lbAAAAAAAAAAABXByZXNzAQEkYWM1MWM2NjYtZDk1ZS04MmNmLTFmNzMtMjk3OGY0ZTk1NmYxAS1yZXNvdXJjZVBhY2suZWRpdG9yLmdvVG9NYXJrLmtleUJpbmRpbmcubGFiZWwBL3Jlc291cmNlUGFjay5lZGl0b3IuZ29Ub01hcmsua2V5QmluZGluZy50b29sdGlwARFlZGl0b3I6dG9vbFBhbmVscwA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DkFjdGlvbkJhcjpEYXRhBmNyZWF0ZQH9A3siYWN0aW9uSWQiOiJhYzUxYzY2Ni1kOTVlLTgyY2YtMWY3My0yOTc4ZjRlOTU2ZjEiLCJjYXRlZ29yeSI6IkNvcmUiLCJlbmFibGVkIjp0cnVlLCJleGVjdXRlT25BZGQiOnRydWUsImljb24iOiJwYWNrOi8vdGV4dHVyZXMvZWRpdG9yL2dvdG8tbWFyay5wbmciLCJpZCI6ImVkaXRvcjphY3Rpb25CYXJJdGVtOmdvVG9NYXJrIiwibGFiZWwiOiJyZXNvdXJjZVBhY2suZWRpdG9yLmdvVG9NYXJrLnRpdGxlIiwidG9vbHRpcERlc2NyaXB0aW9uIjoicmVzb3VyY2VQYWNrLmVkaXRvci5nb1RvTWFyay5hY3Rpb25CYXIudG9vbHRpcC5kZXNjcmlwdGlvbiIsInRvb2x0aXBUaXRsZSI6InJlc291cmNlUGFjay5lZGl0b3IuZ29Ub01hcmsuYWN0aW9uQmFyLnRvb2x0aXAudGl0bGUiLCJ2aXNpYmxlIjp0cnVlfQoBHWVkaXRvcjphY3Rpb25CYXJJdGVtOmdvVG9NYXJrAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWB7ImFjdGlvbklkIjoiYWM1MWM2NjYtZDk1ZS04MmNmLTFmNzMtMjk3OGY0ZTk1NmYxIiwiY29udHJvbElkIjoiZWRpdG9yOmFjdGlvbkJhckl0ZW06Z29Ub01hcmsifQoBHWVkaXRvcjphY3Rpb25CYXJJdGVtOmdvVG9NYXJrAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'ABlJbml0aWFsaXppbmcgR3VpZGUgUGxhbmVzAAVkZWJ1ZwZwbGF5ZXICCUV4dGVuc2lvbgpDb3JlRWRpdG9yB21lc3NhZ2UA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::WidgetCreateGroupPayload',
        b64: 'BnNpbmdsZQABJGVjMTNjMDNkLTIxYjYtNDU0OS04OWRmLTEwNTc4NDNiMTcwYiQ5MmYyN2M0OC05MzI1LTQwNjktOTAzMC0wMzY2OTBkNGY0YzUA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'Dk1vZGFsVG9vbDpEYXRhBmNyZWF0ZQH9AnsiZW5hYmxlZCI6dHJ1ZSwiaWNvbiI6InBsYW5lc0ljb24iLCJpZCI6ImVkaXRvcjptb2RhbFRvb2w6Z3VpZGVQbGFuZXMiLCJpbnB1dENvbnRleHRJZCI6Im1vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmd1aWRlUGxhbmVzIiwic3RhZ2luZyI6dHJ1ZSwidGl0bGUiOiJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLnRpdGxlIiwidG9vbEdyb3VwSWQiOiJtaW5lY3JhZnQ6Y29yZSIsInRvb2x0aXAiOiJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLnRvb2x0aXAiLCJ2aXNpYmxlIjp0cnVlfQoBHGVkaXRvcjptb2RhbFRvb2w6Z3VpZGVQbGFuZXMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::MouseBindingRegisterPayload',
        b64: 'L21vZGFsVG9vbENvbnRleHRJZDplZGl0b3I6bW9kYWxUb29sOmd1aWRlUGxhbmVzJDkwOWEwY2UyLWM5NWYtNmFiYy1kYzExLTM5YWJjNzk5MzAxMAZidXR0b24=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DkFjdGlvbkJhcjpEYXRhBmNyZWF0ZQH9A3siYWN0aW9uSWQiOiJlM2IyNDRmMi05OTRjLTQyOGMtZmYyNS0wNTAxZjIxZTE1MzQiLCJjYXRlZ29yeSI6IkNvcmUiLCJjb250ZW50QmFkZ2VJZCI6ImVkaXRvcjpndWlkZVBsYW5lcyIsImVuYWJsZWQiOnRydWUsImV4ZWN1dGVPbkFkZCI6dHJ1ZSwiaWNvbiI6InBsYW5lc0ljb24iLCJpZCI6ImVkaXRvcjphY3Rpb25CYXJJdGVtOmd1aWRlUGxhbmVzIiwibGFiZWwiOiJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLnRpdGxlIiwidG9vbHRpcERlc2NyaXB0aW9uIjoicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ndWlkZVBsYW5lcy5hY3Rpb25CYXIudG9vbHRpcERlc2NyaXB0aW9uIiwidG9vbHRpcFRpdGxlIjoicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ndWlkZVBsYW5lcy5hY3Rpb25CYXIudG9vbHRpcFRpdGxlIiwidmlzaWJsZSI6dHJ1ZX0KASBlZGl0b3I6YWN0aW9uQmFySXRlbTpndWlkZVBsYW5lcwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWN7ImFjdGlvbklkIjoiZTNiMjQ0ZjItOTk0Yy00MjhjLWZmMjUtMDUwMWYyMWUxNTM0IiwiY29udHJvbElkIjoiZWRpdG9yOmFjdGlvbkJhckl0ZW06Z3VpZGVQbGFuZXMifQoBIGVkaXRvcjphY3Rpb25CYXJJdGVtOmd1aWRlUGxhbmVzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZSllZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOmd1aWRlUGxhbmVzUGFuZQAAAAAAAAAABXByZXNzAQEkZTNiMjQ0ZjItOTk0Yy00MjhjLWZmMjUtMDUwMWYyMWUxNTM0AUJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLmtleUJpbmRpbmcub3BlblBhbmUudGl0bGUBRHJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwuZ3VpZGVQbGFuZXMua2V5QmluZGluZy5vcGVuUGFuZS50b29sdGlwARFlZGl0b3I6dG9vbFBhbmVscwA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'F2xvY2FsLnRvb2xNb2RlLnZpZXdwb3J0NWVkaXRvcjp2aWV3cG9ydEtleUJpbmRpbmc6Z3VpZGVQbGFuZXNUb2dnbGVWaXNpYmlsaXR5/QAAAAQAAAAFcHJlc3MBASQyNmZlOWZjZS1lNWNkLTQyOWQtYWYwYi1lZTYzMTgxM2U5Y2IBSnJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwuZ3VpZGVQbGFuZXMua2V5QmluZGluZy50b2dnbGVWaXNpYmlsaXR5LnRpdGxlAUxyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLmtleUJpbmRpbmcudG9nZ2xlVmlzaWJpbGl0eS50b29sdGlwAQxlZGl0b3I6bW9kZXMA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZSplZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnRvZ2dsZUxvY2F0ZVRvb2xMAAAADAAAAAVwcmVzcwEBJGRmNDNmOGNjLTIwN2UtZDk2NS02ODFjLWU0Y2Y1YzdlYjJkNwE2cmVzb3VyY2VQYWNrLmVkaXRvci5sb2NhdGUua2V5QmluZGluZy50b2dnbGVUb29sLnRpdGxlAThyZXNvdXJjZVBhY2suZWRpdG9yLmxvY2F0ZS5rZXlCaW5kaW5nLnRvZ2dsZVRvb2wudG9vbHRpcAERZWRpdG9yOnRvb2xQYW5lbHMBAAAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DkFjdGlvbkJhcjpEYXRhBmNyZWF0ZQH9AnsiYWN0aW9uSWQiOiJkZjQzZjhjYy0yMDdlLWQ5NjUtNjgxYy1lNGNmNWM3ZWIyZDciLCJjYXRlZ29yeSI6IkNvcmUiLCJlbmFibGVkIjp0cnVlLCJleGVjdXRlT25BZGQiOnRydWUsImljb24iOiJwYWNrOi8vdGV4dHVyZXMvZWRpdG9yL1Bpbi5wbmciLCJpZCI6ImVkaXRvcjphY3Rpb25CYXJJdGVtOmxvY2F0ZSIsImxhYmVsIjoicmVzb3VyY2VQYWNrLmVkaXRvci5sb2NhdGUudGl0bGUiLCJ0b29sdGlwRGVzY3JpcHRpb24iOiJyZXNvdXJjZVBhY2suZWRpdG9yLmxvY2F0ZS5hY3Rpb25CYXIudG9vbHRpcCIsInRvb2x0aXBUaXRsZSI6InJlc291cmNlUGFjay5lZGl0b3IubG9jYXRlLnRpdGxlIiwidmlzaWJsZSI6dHJ1ZX0KARtlZGl0b3I6YWN0aW9uQmFySXRlbTpsb2NhdGUAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAV57ImFjdGlvbklkIjoiZGY0M2Y4Y2MtMjA3ZS1kOTY1LTY4MWMtZTRjZjVjN2ViMmQ3IiwiY29udHJvbElkIjoiZWRpdG9yOmFjdGlvbkJhckl0ZW06bG9jYXRlIn0KARtlZGl0b3I6YWN0aW9uQmFySXRlbTpsb2NhdGUAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiZGY0M2Y4Y2MtMjA3ZS1kOTY1LTY4MWMtZTRjZjVjN2ViMmQ3IiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiJlZGl0b3I6bWVudUl0ZW06d29ybGQ6bG9jYXRlIiwibGFiZWwiOiJyZXNvdXJjZVBhY2suZWRpdG9yLmxvY2F0ZS50aXRsZSIsInBhcmVudElkIjoiZWRpdG9yOm1lbnU6d29ybGRPcHRpb25zIiwic29ydEluZGV4IjoyLCJ0b29sdGlwIjoicmVzb3VyY2VQYWNrLmVkaXRvci5sb2NhdGUudG9vbHRpcCIsInZpc2libGUiOnRydWV9CgEcZWRpdG9yOm1lbnVJdGVtOndvcmxkOmxvY2F0ZQAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAV97ImFjdGlvbklkIjoiZGY0M2Y4Y2MtMjA3ZS1kOTY1LTY4MWMtZTRjZjVjN2ViMmQ3IiwiY29udHJvbElkIjoiZWRpdG9yOm1lbnVJdGVtOndvcmxkOmxvY2F0ZSJ9CgEcZWRpdG9yOm1lbnVJdGVtOndvcmxkOmxvY2F0ZQAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUBeHsiY2hpbGRyZW4iOlsiODdmODdhN2UtMDAzZi1mYTM2LWU5MTQtM2ZmYWM0MmE5N2Q2IiwiZWRpdG9yOm1lbnVJdGVtOndvcmxkOm5hdmlnYXRpb24iLCJlZGl0b3I6bWVudUl0ZW06d29ybGQ6bG9jYXRlIl19CgEYZWRpdG9yOm1lbnU6d29ybGRPcHRpb25zAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiZTlkN2RhYmUtMmMxOC1kNDY1LWNkNGUtMGM2NzQ5MjVlODQ2IiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiJlZGl0b3I6bWVudUl0ZW06d29ybGQ6dGltZU9mRGF5IiwibGFiZWwiOiJyZXNvdXJjZVBhY2suZWRpdG9yLnRpbWVPZkRheS5tZW51LnRpdGxlIiwicGFyZW50SWQiOiJlZGl0b3I6bWVudTp3b3JsZE9wdGlvbnMiLCJzb3J0SW5kZXgiOjMsInRvb2x0aXAiOiJyZXNvdXJjZVBhY2suZWRpdG9yLnRpbWVPZkRheS5tZW51LnRvb2x0aXAiLCJ2aXNpYmxlIjp0cnVlfQoBH2VkaXRvcjptZW51SXRlbTp3b3JsZDp0aW1lT2ZEYXkAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWJ7ImFjdGlvbklkIjoiZTlkN2RhYmUtMmMxOC1kNDY1LWNkNGUtMGM2NzQ5MjVlODQ2IiwiY29udHJvbElkIjoiZWRpdG9yOm1lbnVJdGVtOndvcmxkOnRpbWVPZkRheSJ9CgEfZWRpdG9yOm1lbnVJdGVtOndvcmxkOnRpbWVPZkRheQAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUB/QF7ImNoaWxkcmVuIjpbIjg3Zjg3YTdlLTAwM2YtZmEzNi1lOTE0LTNmZmFjNDJhOTdkNiIsImVkaXRvcjptZW51SXRlbTp3b3JsZDpuYXZpZ2F0aW9uIiwiZWRpdG9yOm1lbnVJdGVtOndvcmxkOmxvY2F0ZSIsImVkaXRvcjptZW51SXRlbTp3b3JsZDp0aW1lT2ZEYXkiXX0KARhlZGl0b3I6bWVudTp3b3JsZE9wdGlvbnMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'D2dsb2JhbC50b29sTW9kZShlZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnRpbWVPZkRheVBhbmVsAAAAAAAAAAAFcHJlc3MBASRlOWQ3ZGFiZS0yYzE4LWQ0NjUtY2Q0ZS0wYzY3NDkyNWU4NDYBLnJlc291cmNlUGFjay5lZGl0b3IudGltZU9mRGF5LmtleUJpbmRpbmcubGFiZWwBMHJlc291cmNlUGFjay5lZGl0b3IudGltZU9mRGF5LmtleUJpbmRpbmcudG9vbHRpcAERZWRpdG9yOnRvb2xQYW5lbHMA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'AP0CW3Jlc291cmNlUGFjay5lZGl0b3Iuc2VydmVyLm5hbWVdIFR5cGVFcnJvcjogY2Fubm90IHJlYWQgcHJvcGVydHkgJ3VuaXF1ZUlkJyBvZiB1bmRlZmluZWQgYXQgQ3MgKE1haW4uanM6MjoxMzU0MTc4KQogICAgYXQgPGFub255bW91cz4gKE1haW4uanM6OToyNjUyNDcpCiAgICBhdCBvbkxpZmVjeWNsZUV2ZW50IChAbWluZWNyYWZ0L3NlcnZlci1lZGl0b3I6NToyMjg0NDcpCiAgICBhdCBhIChAbWluZWNyYWZ0L3NlcnZlci1lZGl0b3I6NToyMjg5ODUpCg0ABWVycm9yBmdsb2JhbAIKQ29udGVudExvZwlTY3JpcHRpbmcHbWVzc2FnZQA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::LogMessagePayload',
        b64: 'AB5Jbml0aWFsaXppbmcgR3JhcHBsZSBleHRlbnNpb24ABWRlYnVnBnBsYXllcgIJRXh0ZW5zaW9uB0dyYXBwbGUHbWVzc2FnZQA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'F2xvY2FsLnRvb2xNb2RlLnZpZXdwb3J0JWVkaXRvcjp2aWV3cG9ydEtleUJpbmRpbmc6Zmx5VG9DdXJzb3JHAAAAAQAAAAVwcmVzcwEBJGIwODVmZjU0LTEyMjItMmI0MS00NWRhLWI3YTllYzY2NTYwYQE4cmVzb3VyY2VQYWNrLmVkaXRvci5ncmFwcGxlLmtleUJpbmRpbmcuZmx5VG9DdXJzb3IudGl0bGUBOnJlc291cmNlUGFjay5lZGl0b3IuZ3JhcHBsZS5rZXlCaW5kaW5nLmZseVRvQ3Vyc29yLnRvb2x0aXABCmVkaXRvcjpmbHkBAgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::KeyBindingRegisterPayload',
        b64: 'F2xvY2FsLnRvb2xNb2RlLnZpZXdwb3J0KGVkaXRvcjp2aWV3cG9ydEtleUJpbmRpbmc6Zmx5VG9TZWxlY3Rpb25GAAAADAAAAAVwcmVzcwEBJDE3Njk5NDgwLWUwYTEtNGZiMi1kZWI3LTgyZTMyYjY0NjUzZQE7cmVzb3VyY2VQYWNrLmVkaXRvci5ncmFwcGxlLmtleUJpbmRpbmcuZmx5VG9TZWxlY3Rpb24udGl0bGUBPXJlc291cmNlUGFjay5lZGl0b3IuZ3JhcHBsZS5rZXlCaW5kaW5nLmZseVRvU2VsZWN0aW9uLnRvb2x0aXABCmVkaXRvcjpmbHkBAwAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZjcmVhdGUB/QJ7ImFjdGlvbklkIjoiZTNiMjQ0ZjItOTk0Yy00MjhjLWZmMjUtMDUwMWYyMWUxNTM0IiwiZW5hYmxlZCI6dHJ1ZSwiaWQiOiJmNzdjNGM5Yy03MzJkLTRjMzEtMmNhMC1jZmU2OGY4N2Y5ZGYiLCJsYWJlbCI6InJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwuZ3VpZGVQbGFuZXMudGl0bGUiLCJwYXJlbnRJZCI6ImVkaXRvcjptZW51OnZpZXciLCJzb3J0SW5kZXgiOjMsInRvb2x0aXAiOiJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLnRvb2x0aXAiLCJ2aXNpYmxlIjp0cnVlfQoBJGY3N2M0YzljLTczMmQtNGMzMS0yY2EwLWNmZTY4Zjg3ZjlkZgAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'FkFjdGlvbjpDb250cm9sVG9BY3Rpb24GY3JlYXRlAWd7ImFjdGlvbklkIjoiZTNiMjQ0ZjItOTk0Yy00MjhjLWZmMjUtMDUwMWYyMWUxNTM0IiwiY29udHJvbElkIjoiZjc3YzRjOWMtNzMyZC00YzMxLTJjYTAtY2ZlNjhmODdmOWRmIn0KASRmNzdjNGM5Yy03MzJkLTRjMzEtMmNhMC1jZmU2OGY4N2Y5ZGYAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'DFVJOk1lbnU6RGF0YQZ1cGRhdGUB/QF7ImNoaWxkcmVuIjpbImJhMTUzYTVjLTQzN2UtYzkwNy02ZTEwLWFmMDU0ZjEzNjY2MSIsImRhY2NkNjIyLTkxNmYtMTFhMy0xNDQ0LWY2YWRlNjEwNjQwMSIsIjVhZWFkOGU4LWYwYmYtZDA5ZS00ODQzLWNhNGVhMjI5OWQ4MCIsImY3N2M0YzljLTczMmQtNGMzMS0yY2EwLWNmZTY4Zjg3ZjlkZiJdfQoBEGVkaXRvcjptZW51OnZpZXcAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0CIntcInR5cGVcIjo1LFwiaWRcIjpcImFjMDFiN2U1LTU0NTQtZDRhZC1hMTZjLWFlYTgxNDc1NjhhYVwiLFwiYmFyQWxpZ25tZW50XCI6MSxcInNpemVcIjo3MCxcInZpc2libGVcIjp0cnVlLFwidGV4dFwiOlwiUCAoW34qaW5mb3wkZGF0YT1wbGF5ZXIucG9zfl0pIHwglCAoW34qaW5mb3wkZGF0YT1wbGF5ZXIuY3Vyc29yRGVsdGFQb3N+XSkgfCBDIChbfippbmZvfCRkYXRhPXBsYXllci5jdXJzb3JQb3N+XSkgfCBbfippbmZvfCRkYXRhPXBsYXllci5jdXJzb3JUYXJnZXRCbG9ja35dIHwgW34qaW5mb3wkZGF0YT1wbGF5ZXIuY3Vyc29yVGFyZ2V0QmlvbWV+XVwiLFwiaWNvblwiOlwiaW5mb3JtYXRpb25JY29uXCJ9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMmJjYmM5OWQtZTM5Zi0zNDllLTAxNDMtYzI3OWJlYjI1Y2QzXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNzA3Y2YzMDgtYjM0OC1jYjM0LTJiYjktNzFkYjhlZjliM2NhXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOGM1ZGU0OTAtNDFiYy1iODljLWQ3MTEtZTQ0NjYyZDc5Y2JhXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOGQ0YTg5ZmYtNDU0YS04YzY5LTIyMmItNWNmY2FmOTkxN2YxXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNDM2NGQ1MzQtZWI1My1kMGQxLTkyYjMtZjAxODMwZDAyZGRkXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNzQ3MDYwOTctZjkzZC0xZjhiLTFhZDUtNTAyZWZkMzk2ODdmXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMzVkZGMyNzQtYjc0Yy01NWRlLTYyZTAtYzgxNGYyMWY5OTMzXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMDk0MzIwZWUtYjU3Ny00MGIxLTFjMzktYTI1MGNhNmZmZTRhXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZGU0NjE3OTUtOTY0My04NmU3LWFmMTgtMDAxOTdmZDdjYzEwXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYWI4MmFmODYtMzgyYS1lZTA0LTM2YTItNzNiOWQ1YzU4OTU5XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOTA3NzQzYWItNjNjMi0wMGI2LWY0NmQtNjJhZGY4N2NmOGZkXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOWRjZjQ5ZjktYzU4Yi0zNDA0LTQ1YjItYmFlNjZkY2UzYjg3XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNTE0OWMwZjItZWI3NC0yMTEzLTU4NTctM2EzNzEwYjg4OGE1XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNjU5NzBkNmMtYjRjYi1mYTkxLTllYWMtZDIzYWY1NjRiMTkwXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOGQxZDFkYzAtN2MyNi02NmY3LWNiZmItZTQyNDhjMGJkMTQxXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNGQyZjZhOTktNTljMi1jYWNhLTBjMzktZmFjOWZkODZlNTc3XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMmUwM2I5MTEtNjE3OC0xNmJlLWUxNWEtNDJjMjAwM2NhZDRmXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcIjJlMDNiOTExLTYxNzgtMTZiZS1lMTVhLTQyYzIwMDNjYWQ0ZlwiLFwiY29udHJvbElkXCI6XCI5M2I2ZTJkMy00NjZhLTY2YTAtMjNiZC0wNDQyOTk1OThhMmVcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYTUwODMzZTMtNDUwMi1kMzE1LTI3NDctNjExNzk4NTY3ODFiXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcImE1MDgzM2UzLTQ1MDItZDMxNS0yNzQ3LTYxMTc5ODU2NzgxYlwiLFwiY29udHJvbElkXCI6XCJiODQyZjgzZS03ZjRmLTliNDktZGI5NC0zYTYwMWI0MzMwODRcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMzUwYTQ5NDMtOWNmMC04MzQ3LTc2YTQtNzBlYzNhYWQ1ZjE5XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcIjM1MGE0OTQzLTljZjAtODM0Ny03NmE0LTcwZWMzYWFkNWYxOVwiLFwiY29udHJvbElkXCI6XCI3MTRkZjU5Ni1iNjM1LWJlOWYtMGI4OS1jNzdiZTE3NzQ2YmRcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNzkxNzI4MmItZWJjNS1iNmMxLWY1ZGMtOTExNzA5ZmYwOGM4XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcIjc5MTcyODJiLWViYzUtYjZjMS1mNWRjLTkxMTcwOWZmMDhjOFwiLFwiY29udHJvbElkXCI6XCI4YzNmMDYxMS05Mzc2LTQwNWItOWJhNi1jZjlmM2I5NTkxMjNcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOTczN2EyZDMtYzM5OS00ODFiLWYxZjUtYTE3NWI0NTgyNDRlXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcIjk3MzdhMmQzLWMzOTktNDgxYi1mMWY1LWExNzViNDU4MjQ0ZVwiLFwiY29udHJvbElkXCI6XCJiNjM4NGUxZC1mYzZkLTgxOTktZTU2Ny01MGM2MTM4YTM0YWJcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNzZjZGJjMDUtYTBmMS0xNjIzLWFiY2ItNTU1NTVjMmE5NDBlXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcIjc2Y2RiYzA1LWEwZjEtMTYyMy1hYmNiLTU1NTU1YzJhOTQwZVwiLFwiY29udHJvbElkXCI6XCI3YWRkNzY2Ny03M2NlLWIyMzgtYWM4Mi03ZTRjMjdmM2Q1MzFcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZjUzMjViOWItZGQ0NS0zYzgxLTM1MzYtNDhhYWMyZmE1MTYxXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcImY1MzI1YjliLWRkNDUtM2M4MS0zNTM2LTQ4YWFjMmZhNTE2MVwiLFwiY29udHJvbElkXCI6XCI2OWFkNWMwOS1lYjM4LTE1NWMtYjY1ZC0wNWZmNjE1NjdmM2NcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiM2RhYWYyZGMtZWM3Mi1iYmIwLWYzMTMtMWE0NmFkMzgwZDM5XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcIjNkYWFmMmRjLWVjNzItYmJiMC1mMzEzLTFhNDZhZDM4MGQzOVwiLFwiY29udHJvbElkXCI6XCI4ZTZmNDIyMi0zZTcwLTU4ZTItYTJiMC1iYTg3YjVhOGQwOTNcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZjVkNWI4OTktZTM1NS0zZmEzLWMwZjEtY2MzNWY4MmI5YWQzXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcImY1ZDViODk5LWUzNTUtM2ZhMy1jMGYxLWNjMzVmODJiOWFkM1wiLFwiY29udHJvbElkXCI6XCI0MWUyMDU2ZC0yYjJmLTkxOTYtMmZlOC0yYWFkODhmMTc1NzlcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNzdjZTRlMzItODFmNy0wMjExLTY0NmUtMGQ5NTBjYzg0OTM5XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcIjc3Y2U0ZTMyLTgxZjctMDIxMS02NDZlLTBkOTUwY2M4NDkzOVwiLFwiY29udHJvbElkXCI6XCI3ZGQyZDM3OC1iODRlLWQ4ODMtN2VmNS1kNmMwMGU4MGNlYTNcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZmIwODI0MmItZDg1OC0yNzMzLWM3NTAtNDg2YzAzYmNjODQ2XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZTVmYzcwY2QtYTAyOC0yMDRkLWI5YjYtNmQ2NWRlZGQyY2RlXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYmFiMWExZTYtOTI4Yi00YmVhLWJhYWYtN2ZhNDk5YWUxYTNkXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYmM1Zjg4ZDQtNzc1NS00ODMyLWZkODYtODU1ODQzMGQ0OGI5XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiNjZkZGQ2OTktZjk2Yy0xNTgwLTNjNjAtN2M3NzM4MTRjYTZiXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiM2YzYTIzMDEtZGUxZC1iMzJhLWVhYjMtYTk1ZTNkYzY5MWM4XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiZTBiYjQ0MDktZjYwZC0xM2YxLTg5NjktMmI0YWIxM2U4ZDdmXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiMDdhNmVmMGMtZjliNS1mMzIwLTYyNjEtNzU1ODExZDc5NGE0XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiMjVlMDk3MGQtMTY1OS0yYTRmLTFkMzUtYzk2NWE1NTgyYTg2XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiMWJkYzEyYmEtZmM3My03NjhiLTA1YmEtYWQxYjhhMDQ4ZjhhXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNGM0NzQ2M2ItMTIxZi1jM2QyLWRjODAtZTg1NDU3MmMxNmI5XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWUie1widHlwZVwiOjEsXCJpZFwiOlwiNjE2MGM0M2EtMWVjZi0yZTZjLTU2ZjQtYzY4ZmE3YTBjMDc4XCIsXCJhY3Rpb25UeXBlXCI6XCJNb3VzZVJheUNhc3RBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYTUxMjIyYTctOWI3YS0zNzMyLWIzZWItNmIyZmQ4ODU4ZTRiXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNWEwM2RkZDktZDQxYi03MGMwLWE4NzEtYmVhMDRlN2NhY2NhXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcIjVhMDNkZGQ5LWQ0MWItNzBjMC1hODcxLWJlYTA0ZTdjYWNjYVwiLFwiY29udHJvbElkXCI6XCIwNGExOTZjNi0xYmI5LTRiMzgtNTBjYi05OTkyZWRhYzZjMzFcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYWM3ZWI0YmYtNmQ0Yy04N2YxLThjOTUtNTI2MmZlZjRhNWRmXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOTY0ZDBkZTItN2ZlZC1lZWFkLTgyMTItZTdjZDEwM2RkNWEyXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMmNmYTMwNzEtYzdmYS00ZjAwLTBjNTAtMDZhZGJhM2NjYzg1XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZGM4NGNjNWMtYmRiMi0yYzE2LWM4YjgtNzJkODdkNGZlZDkxXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOGFjNDY1ZDMtNjA2MS00MDUzLTFlMjQtZjdmNWU3YjNjMWE2XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiM2M0ZWYzZjMtMTNlOC1kYjFmLWUxNjItNGI2YjcyZGY1OWYyXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNWZmZjE1YzgtZWVjOC1mNTc4LWEzMzktOThhOGM0MzBmOWVlXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWUie1widHlwZVwiOjEsXCJpZFwiOlwiNjg1NTI4N2EtNWEyNS0xMWQyLWUxYjEtODA1N2ZmYjQwYzllXCIsXCJhY3Rpb25UeXBlXCI6XCJNb3VzZVJheUNhc3RBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWUie1widHlwZVwiOjEsXCJpZFwiOlwiZDEyODRmNjUtODNhMi1mZGQyLTVmYmQtYTE5YmY4MzYyNTk2XCIsXCJhY3Rpb25UeXBlXCI6XCJNb3VzZVJheUNhc3RBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiZTFiMjkxYTAtZDg5OC02MDE0LTM3N2ItZDQzYTc4N2VlMDY3XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiM2YxNjA5NGUtNmY5YS02NmZlLWY0ZmEtMWZmOTg2OTQ5OWNhXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiYjRjOGFiM2EtNWRhNy04OTJhLWNiYmMtNDg5YTk2Y2I4OGFlXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiNTk1NTlkNmYtMTQ0Mi1lYTA5LWQxOWUtZDkxY2YxZTUyMDBiXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiOTJhMjcyZDMtNmI1YS03YmE3LTFhMjgtYTU5YjNlNjlhOWM5XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiZDlhOTRmMjQtYzNiZS1iMTAzLTk1YTktNTlmNjk3YWI0ZTZiXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiNTRiNGY1MTAtNmQ5Mi00YmE3LTcwYzUtZTlhM2U1ZWQwMTg2XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiY2I5MTMwNjItOGZkOS01NzM4LTA0ZDAtYjQ4MjU2YmJhM2I2XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiNzdmMDIxMTYtOTBiZS0zZThlLWNjMjctODRkNjFhYjlmYmQ3XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiYjRmNzliNDMtMmVjNC1hMzY0LWRjYWItMzZhNjQ1Y2MwZjM4XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiYjFkMDlmZTctNTYyOC01MjdiLTI3ZGQtYWNmOGNhZjE1MTEyXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiZGE2NjVhNTEtYjZjMy1lYzliLWQ2NjYtNjJmYzU1NDhkNTYyXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiMTY1YTA1NTctYzk4NS01MzVmLWRhZmEtZmY3MjM5YjdmZGEwXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiZDNjMjQ0NzAtYzgxMy1jMmU2LWJjN2MtMzBiNWIyZmNkOWMyXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiOWJiMzkwYTktOTgyYi01YjU1LTY2NzgtZWZjYTJkMWIwYWRlXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiOWY0NDhiOTQtYWUwYi1lYTg1LTE1NWEtYTYzZjZlNTdhMDczXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiYTcwYmJlYzItYTU1YS1iZTdjLTQzM2QtMTNlYjFhMGY2MDc1XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiZDhjYzI0ODgtZThiYS1lYTRiLWEyODgtNDc3MjgzMWNhODBjXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWEie1widHlwZVwiOjEsXCJpZFwiOlwiMTVmMjg1ZjUtZGFmNi1mMmIwLTBhZTctYzI4MTZjYTM5ZTFjXCIsXCJhY3Rpb25UeXBlXCI6XCJTdGF0ZWZ1bEFjdGlvblwifSIKARpFZGl0b3I6OlNlcnZlckFjdGlvbkV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWEie1widHlwZVwiOjEsXCJpZFwiOlwiN2MzZjc5ZDUtNThkMy03ODExLTEwZDEtZmFlZTgxNDkxZGNlXCIsXCJhY3Rpb25UeXBlXCI6XCJTdGF0ZWZ1bEFjdGlvblwifSIKARpFZGl0b3I6OlNlcnZlckFjdGlvbkV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiNjFhOTI4NDEtNTc3Yy04ODNhLTBmYzctYmMwOWI5YTQyOGI2XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiZDU5NzMyZTQtOTUxYS0yODgwLTU0MzctYTNiNjNmYTIyNDE0XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiOTFmNDNkZTgtNzIwMi05NGJhLWQ5YzktZDk4MmI3MDg0ZDBjXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiMmNkNGJhODUtMDc0My02NjU1LTQ2MGItMDFhZWFlNzRmZjc1XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiODg0ZTY5NDEtMzZlMi1jMjcxLWM0YTMtNzQ1NWJjZmEyNmQ4XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiMDRlODNkZmEtYzU3NC0xNTdkLTczZTctMjA0NjBkZTQ3YTBkXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiODM5MDcyZWEtNTQ1OS1iY2U5LTYwNzEtYWE2MzUzNzZkNDJkXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiNzZmN2M1ZjktN2M4OC1lNjgwLTcwNDMtYjVhNTZhNWJlZTdmXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiNjNmZGE4YTYtMzUzZS1hNmZiLWU5MWUtOTYzZmUzM2FjYWY2XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiZDM5YjlkNjItNjdhYi00YmQzLTNlOGMtMTgxMDhlN2M3YjA4XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiNmZhNmI0NmUtNDkwOS1hMmI5LTczMGMtYzI2NDRjYmVmNzliXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiMmQ0YzNkMzktNjAzNy00ZWI2LTM5MDItYWE3NTc3YTViNmFkXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMTMwNTk3YWMtZDBiYS00MzRiLTQ5YzUtZmMxMGMyNWEwMjI3XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWEie1widHlwZVwiOjEsXCJpZFwiOlwiY2JjMDViMTUtZjk2Zi1hZDRlLTExN2MtN2VhMTEzNDEzNGNmXCIsXCJhY3Rpb25UeXBlXCI6XCJTdGF0ZWZ1bEFjdGlvblwifSIKARpFZGl0b3I6OlNlcnZlckFjdGlvbkV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWEie1widHlwZVwiOjEsXCJpZFwiOlwiNzY2Nzc1YzEtZDRkNi01M2I2LTA5NzgtMDVmNjc2ODE1MDM1XCIsXCJhY3Rpb25UeXBlXCI6XCJTdGF0ZWZ1bEFjdGlvblwifSIKARpFZGl0b3I6OlNlcnZlckFjdGlvbkV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWEie1widHlwZVwiOjEsXCJpZFwiOlwiMTRjZDYwN2ItZTJmNC1hOGE5LWZkYWQtZWRjNGM5YzgxMWRhXCIsXCJhY3Rpb25UeXBlXCI6XCJTdGF0ZWZ1bEFjdGlvblwifSIKARpFZGl0b3I6OlNlcnZlckFjdGlvbkV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMGNiOTRmZTItOTIwYS1kODU0LTliOTYtZDY2Mjg0NmFjMTBmXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZWNlZTRlMzEtYjVjMy04NmIzLWNhY2QtNmUyZjY0NDg5NGVlXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNWI4M2U3OWQtNTI1NC02ZTQxLWU0ZDItMjg3NjA1N2U5YzkwXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiZGFjMTJmYzktZDg3ZS1hYzM1LTdiNjQtMjA0MWIzYzg4MDMxXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiMWY2YmVmYWMtYzNiNy1hYTNjLWE3MTktNzJjMzJiYjYzYzUxXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiNTUxMjg1NTYtMWMwMi00MjU1LTAxNGMtMjNjNmM3NGQyNzhmXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiMmM3YWM1ZGQtYjExZS0yYWNhLWIyZjQtNjcyOTExMGNmOGViXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiNTcxNmI5ZWEtZjVlNC0zNWE1LTBiZTAtN2Q3YjE4MDVlNzIxXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiZjU2ZmRmYzEtMzYxZS0yYmIzLTIwYTItY2RhMDg4YTY4NjMxXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZmFlYjYxMzEtZWU4Ny1hZGQ1LTZhNTEtNmRiMmI3MTYzOTk5XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWUie1widHlwZVwiOjEsXCJpZFwiOlwiMmYyNDVlNGMtYmM4MS1lODI0LTA0MTAtODdlZjM4NTk1NjEyXCIsXCJhY3Rpb25UeXBlXCI6XCJNb3VzZVJheUNhc3RBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZmM2ZjFjZDMtOTczYy1kMmVmLWM4ZTAtNDZhNjBlZjVhOGI0XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYmEzMDhhYmItZjNlZi03NWY2LWRjM2EtMTk3YzQxNTZhNmNlXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNDFkYWQ5MGQtNzZkNS02NTc0LWJmMzYtNmFiNDQ5MDUxYzMzXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMDgyNGI2MDYtNGJlZS03MjYyLThkNTItZjM2ZjIxMWE0Mjc0XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNThkZTE0N2QtZDIwYS04M2NlLTg2NzktOGY5NTgzYjI5Yjg5XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYmFmNTdkM2EtM2Q3NS03ZDAwLWFjZDEtZGFiMmNiY2QyYzE4XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMDk4NDBhZmQtZWIyMy1hNWE0LWQwOGYtYzk1MGQ2YWE0ODljXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYjYwMGIyM2YtMmZkMy0zNDQ2LTdkOGUtMzEyZjVmOTg3NGE1XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWUie1widHlwZVwiOjEsXCJpZFwiOlwiNTczYjE4Y2QtYjdkNi04YmUxLTc0ZTUtOWVkZGRlZjE3MjlhXCIsXCJhY3Rpb25UeXBlXCI6XCJNb3VzZVJheUNhc3RBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNzFkZTg5ZDYtOWMwNy02NDM3LTU3YTgtNWRjZDY3ZmQ1N2FmXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYWJiMjMzYzYtMGVhZC05YTZjLTg5YzItZTA2MDJhODA0MTNhXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZTI1NzUxYWUtNTVjNS1lN2Y0LTdmMWMtN2M3MTgzZjljMTFkXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNDM4ZGE2YWQtNTg0Zi02YmE3LWJlZDMtODdjNDllZDE5OGZlXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMDllMjk2MjktZDcyNC04ZWYzLTExNTYtNjQ3ZjQ1ZmEzODQzXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWEie1widHlwZVwiOjEsXCJpZFwiOlwiZWE0ZjEyZGUtNTIxNy1kZTNjLTgwZjEtZGIxMzc0ZTM3MjlkXCIsXCJhY3Rpb25UeXBlXCI6XCJTdGF0ZWZ1bEFjdGlvblwifSIKARpFZGl0b3I6OlNlcnZlckFjdGlvbkV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZTM4N2Q4NTMtMTFjZS1mYjU4LWJmN2QtMDI1MTU5ZDY3NTU3XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYjEyZjlhNGItYTRiMi1mMzhmLTc5MGEtMzhiY2RiYTk5NjdmXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNThmMTNiNjctZWQyYi1kMWMzLTZhNjUtZmZmY2EyN2FmZjI0XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOWYyOGNiNzAtYmZhMC1jMDQ0LWRlY2UtZWFiNTI0YWJmOTNkXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMTQwZmQwMDktZDE0MC00ZGViLTg5MWYtY2U4NzY0YTAyMjM3XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMzVkZGE1OTUtN2UxYy03MjdhLWU1NjMtOGI1NmQzOGM5MWQwXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNDk0MDMyODYtYzE2Yy04ZjU2LTc3OTgtYzhlZDE3MTAzZjNkXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWUie1widHlwZVwiOjEsXCJpZFwiOlwiYzgwM2YxM2UtMjJlOC03MmU5LTgyNmMtZDdmMWUxYjkzM2UxXCIsXCJhY3Rpb25UeXBlXCI6XCJNb3VzZVJheUNhc3RBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMGM4MTg4YWEtNGJiMy0xODMwLWE3MzQtMjc0ZDUzMjMyMWIyXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiODY3ZWQwOGMtNjUxZC0zOTQ1LWQzMmEtMWQ0YjU1YjI4MmM5XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiMzVhNDk2NjEtYmViNy00YTM2LTQ1MDAtMzZiYTM2ZTVhYTRlXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiMWRiMWJhMmQtN2Q2Ni1mY2IzLTcxMjktMzBkMjU3MGE4NTAwXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiYzBkNzU0YTQtODM3MS1mODZiLWM5MTAtN2ZkOTY0MmJkMmIyXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiZTllOTU5NDAtNTY3NC1kODNlLTE5ZDgtOTNkOTIyOGM3MDkxXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiYWExODBjMDYtOTFkMC03OGFhLTI0ZjYtNWEwNTc2NzkxOTk0XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZGMwNWU0NGItMTk3My0yY2Y0LTU4YjYtMzA5MGIyM2NhOTlmXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWUie1widHlwZVwiOjEsXCJpZFwiOlwiNzdmM2UyNDMtY2M2Yy0zZDYzLTlhYzYtYjg5YmMzMzYyNGNhXCIsXCJhY3Rpb25UeXBlXCI6XCJNb3VzZVJheUNhc3RBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMGIzN2U1ODEtNjFmOS0yODU5LTFlODItNjA1NjgyNThiMzNlXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMjAyZDhlYmMtMmIxZS05YTRmLTk5M2EtY2RjMzZlYzFjMzE0XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMzc4NmU4M2YtOTMxZS0zMzU2LWQyYWUtMTUxZTI4NTk4NGQ2XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZWI2YjljMTMtYzI3ZC1iYTBmLTIzMDEtNGMzYTM0NDlhZjUwXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZjVlOTEwOGItN2U3Ny0yNjNlLTEyZDUtNzdhZGFlNThiZTEwXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiOWFmMDYxNWMtZTAzNi1iYmViLWI0ZjEtZmE1Njg5YTk3NjVlXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiYTJlNmRlYjUtZDJhZi1hNTQ4LTRhNDItNTlhMzIyYThmOGI0XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiMjZiYmMwNTMtYzkzYy04MDljLTBhZjktZWNkNmNiMmQ5YTZiXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiNjhlZGU4MDktNzJkYi0yOTQzLTg2YTItYWViMmI2N2ZmYjA5XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiZjFmN2YwNjEtNjFkZC05N2Q5LTA1ZjAtN2E2OTA0ODRjZTgxXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiMDc0OTQ4N2MtNWViMy0xZjYwLTEwZTctMzlhZjZiNjRiNjQ2XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZDgyNmIyODEtMzYwMC03NDRlLTVhNDctMWVlODU5OGIwMDJjXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWUie1widHlwZVwiOjEsXCJpZFwiOlwiOGZiNDhlOWYtNzI0MC0wZTVkLTc3ZmEtNzdlMmZlMzBlZGIyXCIsXCJhY3Rpb25UeXBlXCI6XCJNb3VzZVJheUNhc3RBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZjNkYzQ1YzMtNDMxNy05NjQ1LWY2NDgtMzc2OTc4NmZjMTk1XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMDMwNDViNjAtYTc4ZS05MzFjLWFmNDMtNzNiOTVmYjBhZjQ3XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZWU1ZjhkZWYtZGIyNy1iODYzLTMxZDctYTY0ZmFiZGU0YzY4XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYTMzOThjZDgtZWRiOS1mMzc5LWRmMmEtZDEwN2VlNmI5ZjgyXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOGYxOTlhNTAtMDNjZS02MDI4LTI2MzQtMTRmOTU5NWNlNTU2XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZDVhYTE1NjUtM2Y0MS05NTczLTExY2EtYmEwNjM0NjMzNzgxXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiN2JjYzZhYzEtMzRjOC02ZGJhLTQxMjAtZDQxODA3ZjhlOWJkXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNGRmZWMyNWYtNzg5MS0wZmE4LWI4MTAtOGNmMWJjZDg1YTUxXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZDYzNWFlZjAtN2I5My1lMjAwLTI4OGUtM2MzM2QxNjNiMjE3XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNGEwNTM5NmItNzQyMi02NWUyLWEyODgtOTIyZmRlNTdhMjlkXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYzViNzI5MjItYTYzOC1iZDdiLTQwODQtM2E5Yjg2OWI5OTNhXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNzA1MDJlOTItNDI4Mi0xMGY4LWFiY2QtOTJkODk1MTE5NTcwXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMWQ0MWU4NWYtN2U1Ny03ZTFhLTFlNTItZDk0ODZiNjU3NTFjXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYWFjZjk5Y2ItYTQyNC1jNjAxLTA0MTEtYzgwNjVjZmI3ZGYzXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiM2M1ZjIwYTQtZmRhMS1jY2RjLTJkYjAtNDRjMDhjY2VkZTVhXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNGJkNDcxMWUtNTVhYS03NGM1LTkzMzktNjgyM2JkMWIxYjM0XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZTgwNTg4YWMtNWEzNi02YTRlLWVjNjAtOWE5MDc0NTExYWQwXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWUie1widHlwZVwiOjEsXCJpZFwiOlwiMDEzMGY1MjMtMDI2MS00MmQyLTNlYWItNmQ5MWJkOGRmNTUxXCIsXCJhY3Rpb25UeXBlXCI6XCJNb3VzZVJheUNhc3RBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYTU1NDdlNTktZDdlZi02ZmJlLTBiM2ItNmJlM2IwNzJlODBlXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMzRiODE5NDYtNzNhZi03ZDhmLWNjZjctNjVlMDhkNmM0MTZhXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMDU5NWQ4MWYtYThhMS01NTdkLWI1YmUtMjE5NjJkNTBlODMzXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOTRiMGFlM2QtNDg0YS1hYWNiLTEyZTktYTU5ZWM2MzAxYjIyXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0BIntcInR5cGVcIjo1LFwiaWRcIjpcIjgyNWI2OGRlLWRiYTItMDM0My03NjRkLWU2MTBkNGRjZDUxMFwiLFwiYmFyQWxpZ25tZW50XCI6MCxcInZpc2libGVcIjp0cnVlLFwidGV4dFwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnN0YXR1c0Jhci5jb25uZWN0ZWRQbGF5ZXJzXCIsXCJwcm9wc1wiOltcIjFcIl19LFwiaWNvblwiOlwicGxheWVyc0ljb25cIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOTAwNzI0M2MtZDA1Yi1hMWI0LWE2NjEtZjhiMzZlOTExOGU4XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZGFmMzRkMDEtYzMwOC1jZDg4LTMyMDItOTk3OThhOGNlMmVhXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcImRhZjM0ZDAxLWMzMDgtY2Q4OC0zMjAyLTk5Nzk4YThjZTJlYVwiLFwiY29udHJvbElkXCI6XCIwZmIwMjQ0Ni0zNThlLWE5YWMtYzQ1Mi0wMzhlN2E0OTc5OTlcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNTIxM2FhOWQtN2Q1Ny0zZWFjLTM5MDgtODRiZjc0MTg1ZTM2XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcIjUyMTNhYTlkLTdkNTctM2VhYy0zOTA4LTg0YmY3NDE4NWUzNlwiLFwiY29udHJvbElkXCI6XCJkMTU2OWUxOC0wNDY3LTY1MzEtMWY2ZC1iYTA1YWE3YzBjMmFcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZDUzNGI3YjEtMjhkMC00OWZjLTIxMGYtODk1MWE1MjJiZTJhXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcImQ1MzRiN2IxLTI4ZDAtNDlmYy0yMTBmLTg5NTFhNTIyYmUyYVwiLFwiY29udHJvbElkXCI6XCIxNTBmMDVhNy03MmU2LTk2NjUtMjgzMy00NzM0OWE4NmMyODNcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWEie1widHlwZVwiOjEsXCJpZFwiOlwiYWJiZTMwMTQtYTQ0My01ZDM5LWQ3NTgtYWIwZjdiZTM2NzZlXCIsXCJhY3Rpb25UeXBlXCI6XCJTdGF0ZWZ1bEFjdGlvblwifSIKARpFZGl0b3I6OlNlcnZlckFjdGlvbkV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiYWY2YzRjZjAtY2IxNi1iNzQyLTdlODEtYzQ4YWQ0Y2JhZGM5XCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiN2EyMTM0MzQtNjNlOC0wZWE3LWNiZWYtMjdiZmE1NTcyNmZjXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiZTBiMzg5OTItMmY3ZC1jODQ3LTAwZmQtNjc1MTA3OWRhMWUzXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiODM1ZGZhYzEtMWFiOS0yNzg1LTZjMDUtY2U1NjMzOGFjZGFhXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiYjQ0NDcwMTctZTllOS03N2FmLTgzZjctOTc5NjQzYzM1NDAwXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWMie1widHlwZVwiOjEsXCJpZFwiOlwiZDM1Zjg1ZGYtODAyNS1lZDA5LTI4N2MtYjhjZGY5ZTQzMGQxXCIsXCJhY3Rpb25UeXBlXCI6XCJDb250aW51b3VzQWN0aW9uXCJ9IgoBGkVkaXRvcjo6U2VydmVyQWN0aW9uRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNmNhZGI2ZDctZjA2MS04ODc1LWFhNGItZGE2ZDM3NDIwNTIyXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWUie1widHlwZVwiOjEsXCJpZFwiOlwiZDkxM2VmOTQtMzgxMC1iNDljLTMxNmUtOGZiN2YwYjM5NzFiXCIsXCJhY3Rpb25UeXBlXCI6XCJNb3VzZVJheUNhc3RBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNjkxOGNhMzktOGJjYi0yNjY0LWJmMDktMmRkOGNmMmEyNWYyXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWUie1widHlwZVwiOjEsXCJpZFwiOlwiNjQ1ZDBjNWUtMzI2YS0yMDE3LTM0YzItNGQyYmU5YWZhY2Y1XCIsXCJhY3Rpb25UeXBlXCI6XCJNb3VzZVJheUNhc3RBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNDEzNjExZDctYmIxMC1jZmYyLWI4NzYtNzRmZTQ3ZmU0ODY3XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNDY2Y2Q1NjAtMmVhOC02YjVmLTZiZDItMjA4MWRhYTk5MjcwXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMGU4YWIxMGQtZmI2Yi1kNzg2LWIzZWItY2JjZjBiYTkzMDg2XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNTQ0ZGJhZmMtZmE2OS1mNjJhLWJkMTQtMTAyMTRjYThmMTg5XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYmY5YTczYWItNGUxNC00OWM2LTM2OTgtNWExMzY0MTJkNWZmXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMTgyMDVjMWUtN2ZiMS0zOTAyLTRlMDAtZWEwMmE5YjY3YWJmXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNmRjYzY4NmUtMDg1Zi04ZDYzLTJmYjctY2Y5NjNiMjM2YmRiXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNGQzODM5MjctY2Y5NS1lZWRlLWFkMTYtZjIyNWM2YzlmZDBiXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiN2U4N2MzM2QtZDQ2Zi0wYWMzLTViYWYtNGVhZjEyYmE4Y2YwXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZmYwM2RkOWUtNTQ5Mi05NTA4LTExYWQtMWMyNWEyZGZlZmEzXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMTdlNjk0YzUtMzFkNS00MGI1LWQ1MGItNWFmY2U2MGYxNjhjXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiN2Q3ZGQwNjgtMTYxZi1lZmNjLTk3ZTAtN2QyZjlhYWM5MWY1XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZTU3Nzc1NzktZGQ4YS1jMTc5LWViM2YtMTFiYmYxNGUzMGNmXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOTYwMDUzZWItZDc3MS0xNjQ1LTVhNmQtOWM1OGJjMDE0NjMwXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiY2EwOTdkNWUtMGM2Ny1lNGNiLTBjYjEtMDc1NmQyNzU3NWM1XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMDJkZmIzMzUtM2M5Zi1lZjEyLWQ1ZWYtZDQ1MmVlMjI2NDZlXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMzFjNjMyOTctNzMxYS1kMTJmLWI2NTYtNjRkOGNmYWY1YTI3XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYWM1ZDMzNzAtMzdiZS1jNGY2LTZmNWQtZGUxMmQ1MjBlYWY5XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWUie1widHlwZVwiOjEsXCJpZFwiOlwiOTkzY2NiMTgtZjkyNS00OGFlLTA4ZDQtMTVhNjE0MGJlMmE1XCIsXCJhY3Rpb25UeXBlXCI6XCJNb3VzZVJheUNhc3RBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOTAwNjVkZWMtMDQyZS1jZjI2LTIyMzctYzhlYWVhZjU2ODRhXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYTJjMzQxNTgtMTM3OC0yYmU1LTFjMGEtYzYwNTExZTFiNzcxXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYjY3ZTA1YjUtNTIwNy1hMDZkLWViMGUtNDg0MjFjNzU0YzFmXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYjE5ZmIxYmMtOWU3ZS1hOTFjLTljMzYtOTVkZmJlOWE5YzYzXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNTI4Y2RjMzgtNDM1NS0yMTcwLWM0ZjktZTQzM2FmMjkxMDBmXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZGE3M2YwODEtMDg5YS0zOTcxLWJiNmQtOGRkNGQ1YzM3YjY3XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcImRhNzNmMDgxLTA4OWEtMzk3MS1iYjZkLThkZDRkNWMzN2I2N1wiLFwiY29udHJvbElkXCI6XCIzZmE5YmU3NS1kZWMyLTNmNmEtOGFiNC0zYTg1Mzg5OGE4OTBcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYWM1MWM2NjYtZDk1ZS04MmNmLTFmNzMtMjk3OGY0ZTk1NmYxXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOWNkZjYwMjEtNTUxZS0xZmYxLTA2YzItMmIzZDkwMTBjZjJhXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcIjljZGY2MDIxLTU1MWUtMWZmMS0wNmMyLTJiM2Q5MDEwY2YyYVwiLFwiY29udHJvbElkXCI6XCJlMzA4NDA0Ny0xY2Y2LWRlNTctZTg3Ni1hNTY0ODEwNTRiY2FcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMjcwZTA0ZmUtNzI1MC1mOTMwLTJiYjctYWY4NjRkNjc0MTI4XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcIjI3MGUwNGZlLTcyNTAtZjkzMC0yYmI3LWFmODY0ZDY3NDEyOFwiLFwiY29udHJvbElkXCI6XCIzZmE3NmRlYi00NzZiLWM5NTgtOWUzZi1kODI1NDUzNTY5MzNcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZTU4OTVlOGQtZjMwNi1kMTk1LTMxNWUtMGZiMjY0ZDZjNjhjXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcImU1ODk1ZThkLWYzMDYtZDE5NS0zMTVlLTBmYjI2NGQ2YzY4Y1wiLFwiY29udHJvbElkXCI6XCI2NWQyNTI1ZC0zZjYwLWIyNGItNWI4NC00ZGY1YzNiYzZkNTFcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYWUwOTk3NmYtMWM2My04MjhmLTM4Y2MtMjc3MmI5MzcyZmEwXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcImFlMDk5NzZmLTFjNjMtODI4Zi0zOGNjLTI3NzJiOTM3MmZhMFwiLFwiY29udHJvbElkXCI6XCIxMjZkZjM4ZC01NTJmLTFhMWUtMTZlNS1jNTYwYzhmNmVmOWRcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiY2RmNjI5MGMtZWNlNC0wZDY2LTJlYjctNTc1YWY3OGQyMjQ3XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcImNkZjYyOTBjLWVjZTQtMGQ2Ni0yZWI3LTU3NWFmNzhkMjI0N1wiLFwiY29udHJvbElkXCI6XCIxYmI4YjQyNi02MGZhLWU1YWYtMDBhZS03YzE2NTdmNDYzNjBcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYjRiZDVhMWEtYTQyNC04MjE4LTEyYjYtYmU5ZDI2MWI3ZTQzXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcImI0YmQ1YTFhLWE0MjQtODIxOC0xMmI2LWJlOWQyNjFiN2U0M1wiLFwiY29udHJvbElkXCI6XCIzYTE5ODk3Mi1hNGRkLThjZDEtNzUxZS01Y2Y0MWFjMWJlOWNcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYTVkZGEyODktOTEwOC1iMjViLWYwNDUtZWRlNzczMzI1MDI2XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZTNiMjQ0ZjItOTk0Yy00MjhjLWZmMjUtMDUwMWYyMWUxNTM0XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAWUie1widHlwZVwiOjEsXCJpZFwiOlwiOTA5YTBjZTItYzk1Zi02YWJjLWRjMTEtMzlhYmM3OTkzMDEwXCIsXCJhY3Rpb25UeXBlXCI6XCJNb3VzZVJheUNhc3RBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMjZmZTlmY2UtZTVjZC00MjlkLWFmMGItZWU2MzE4MTNlOWNiXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiY2RkMDhjODAtZmEzNi0yNzExLTE5OGQtNTQxZGE0NTczYTQ1XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcImNkZDA4YzgwLWZhMzYtMjcxMS0xOThkLTU0MWRhNDU3M2E0NVwiLFwiY29udHJvbElkXCI6XCJkMzNhM2RjNC0zOTg3LTI1NmUtY2JiMi0xODJjMzUwMjM0YTlcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiOTE2MTk2YTQtMmNhNy02ODMzLTM3MGMtZmM3NDMxOTZmNWJhXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAX0ie1widHlwZVwiOjExLFwiYWN0aW9uSWRcIjpcIjkxNjE5NmE0LTJjYTctNjgzMy0zNzBjLWZjNzQzMTk2ZjViYVwiLFwiY29udHJvbElkXCI6XCJmMjgyYjhjMS02MWUyLTA5ZDktOGJhZS0yYTJlYjJkOTg3MzhcIn0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZGY0M2Y4Y2MtMjA3ZS1kOTY1LTY4MWMtZTRjZjVjN2ViMmQ3XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiZTlkN2RhYmUtMmMxOC1kNDY1LWNkNGUtMGM2NzQ5MjVlODQ2XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiNGJkOTYzNjgtNDk0Yy0zMGMyLTRkYWEtZmYwNDRjZmJjNTc5XCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0MIntcImlkXCI6XCI0NDU4Y2QzZC03Yjc3LWY3MTItOTA5MS0xNTEyNmUyNDAyZTRcIixcInBhbmVUeXBlXCI6MixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpoaWdoUHJpb3JpdHlGaWxsQ29uZmlybWF0aW9uXCIsXCJjb2xsYXBzZWRcIjpmYWxzZSxcImhhc01hcmdpbnNcIjpmYWxzZSxcImhhc0V4cGFuZGVyXCI6ZmFsc2UsXCJpdGVtc1wiOlt7XCJpZFwiOlwiMDEyZGE2YzctNzI1Ni1kNTE5LTEwZjUtN2I1NjMzNjM0YmMzXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VGV4dFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCI0NDU4Y2QzZC03Yjc3LWY3MTItOTA5MS0xNTEyNmUyNDAyZTRcIixcInZhbHVlXCI6XCJcIixcIm9wdGlvbnNcIjp7XCJib3JkZXJcIjp0cnVlLFwiYWxpZ25tZW50XCI6MX19LHtcImlkXCI6XCI0N2ZhMWYzYS00OWYxLTA4M2ItNDY0MC1mYjc4YTY3MmQ4NWVcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpUZXh0XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcIjQ0NThjZDNkLTdiNzctZjcxMi05MDkxLTE1MTI2ZTI0MDJlNFwiLFwidmFsdWVcIjpcIlwiLFwib3B0aW9uc1wiOntcImJvcmRlclwiOmZhbHNlLFwiYWxpZ25tZW50XCI6MX19LHtcImlkXCI6XCIwMmM4NDZmZC04OTIwLTRjMzctN2ZhYS1hNzllNzYyNzkwOWFcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpEaXZpZGVyXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcIjQ0NThjZDNkLTdiNzctZjcxMi05MDkxLTE1MTI2ZTI0MDJlNFwifSx7XCJpZFwiOlwiOTNiNmUyZDMtNDY2YS02NmEwLTIzYmQtMDQ0Mjk5NTk4YTJlXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6QnV0dG9uXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcIjQ0NThjZDNkLTdiNzctZjcxMi05MDkxLTE1MTI2ZTI0MDJlNFwiLFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJlZGl0b3Iuc2hhcmVkVXRpbHMuaGlnaFByaW9yaXR5RmlsbEd1YXJkLnllc1wiLFwidmFyaWFudFwiOjN9fSx7XCJpZFwiOlwiYjg0MmY4M2UtN2Y0Zi05YjQ5LWRiOTQtM2E2MDFiNDMzMDg0XCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6QnV0dG9uXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcIjQ0NThjZDNkLTdiNzctZjcxMi05MDkxLTE1MTI2ZTI0MDJlNFwiLFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJlZGl0b3Iuc2hhcmVkVXRpbHMuaGlnaFByaW9yaXR5RmlsbEd1YXJkLnllc0FuZERvbnRSZW1pbmRcIixcInZhcmlhbnRcIjozfX0se1wiaWRcIjpcIjcxNGRmNTk2LWI2MzUtYmU5Zi0wYjg5LWM3N2JlMTc3NDZiZFwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJ1dHRvblwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCI0NDU4Y2QzZC03Yjc3LWY3MTItOTA5MS0xNTEyNmUyNDAyZTRcIixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwiZWRpdG9yLnNoYXJlZFV0aWxzLmhpZ2hQcmlvcml0eUZpbGxHdWFyZC5ub1wifX1dLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0CIntcImlkXCI6XCJlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpoaWdoUHJpb3JpdHlGaWxsQ29uZmlybWF0aW9uXCIsXCJwYW5lVHlwZVwiOjUsXCJ0aXRsZVwiOlwiZWRpdG9yLnNoYXJlZFV0aWxzLmhpZ2hQcmlvcml0eUZpbGxHdWFyZC50aXRsZVwiLFwidmlzaWJsZVwiOnRydWUsXCJjYW5Vc2VyRGlzbWlzc1wiOnRydWUsXCJjb250ZW50UGFuZUlkXCI6XCI0NDU4Y2QzZC03Yjc3LWY3MTItOTA5MS0xNTEyNmUyNDAyZTRcIixcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf05IntcImlkXCI6XCJjYTIzOTU4Yy1kMjRhLWRlYzAtYTQ4Ni0xZmI0MGYxZjkwNDhcIixcInBhbmVUeXBlXCI6MSxcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wuc2V0dGluZ3NQYW5lLnRpdGxlXCIsXCJ2aXNpYmxlXCI6ZmFsc2UsXCJpdGVtc1wiOlt7XCJpZFwiOlwiOTJiZmE2YjctN2Q5OC00NzY3LTBlZGUtZDI3NTdiZDQyNzQwXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VG9nZ2xlR3JvdXBcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiY2EyMzk1OGMtZDI0YS1kZWMwLWE0ODYtMWZiNDBmMWY5MDQ4XCIsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiYjQ1NzAwODYtZTlkMC1mOTI2LWMxNWEtMTNiNmJjOTdmOGY0XCIsXCJ2YWx1ZVwiOjEsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5tb2RlU2VsZWN0aW9uLnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubW9kZVNlbGVjdGlvbi50b29sdGlwXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlLFwiaXRlbXNcIjpbe1widmFsdWVcIjoxLFwiaWNvblwiOlwibWFycXVlZUljb25cIixcInRvb2x0aXBcIjp7XCJ0aXRsZVwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubW9kZVNlbGVjdGlvbi5tYXJxdWVlLnRpdGxlXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnRvZ2dsZVNlbGVjdGlvbnwkZm9ybWF0PVsqaW5wdXRdfl1cIl19LFwiZGVzY3JpcHRpb25cIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLm1vZGVTZWxlY3Rpb24ubWFycXVlZS50b29sdGlwXCIsXCJwcm9wc1wiOltcIlt+Km5ld0xpbmV+XVt+Km5ld0xpbmV+XVwiLFwiW34qaW5wdXR8JGlkPWVkaXRvcjp0b29sTW9kZUtleUJpbmRpbmc6dG9nZ2xlU2VsZWN0aW9ufCRmb3JtYXQ9WyppbnB1dF1+XVwiXX19fSx7XCJ2YWx1ZVwiOjIsXCJpY29uXCI6XCJicnVzaEljb25cIixcInRvb2x0aXBcIjp7XCJ0aXRsZVwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubW9kZVNlbGVjdGlvbi5mcmVlaGFuZC50aXRsZVwiLFwicHJvcHNcIjpbXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnRvb2xNb2RlS2V5QmluZGluZzp0b2dnbGVTZWxlY3Rpb258JGZvcm1hdD1bKmlucHV0XX5dXCJdfSxcImRlc2NyaXB0aW9uXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5tb2RlU2VsZWN0aW9uLmZyZWVoYW5kLnRvb2x0aXBcIixcInByb3BzXCI6W1wiW34qbmV3TGluZX5dW34qbmV3TGluZX5dXCIsXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnRvb2xNb2RlS2V5QmluZGluZzp0b2dnbGVTZWxlY3Rpb258JGZvcm1hdD1bKmlucHV0XX5dXCJdfX19LHtcInZhbHVlXCI6MyxcImljb25cIjpcImV5ZURyb3BwZXJJY29uXCIsXCJ0b29sdGlwXCI6e1widGl0bGVcIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLm1vZGVTZWxlY3Rpb24ubWFnaWMudGl0bGVcIixcInByb3BzXCI6W1wiW34qaW5wdXR8JGlkPWVkaXRvcjp0b29sTW9kZUtleUJpbmRpbmc6dG9nZ2xlU2VsZWN0aW9ufCRmb3JtYXQ9WyppbnB1dF1+XVwiXX0sXCJkZXNjcmlwdGlvblwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubW9kZVNlbGVjdGlvbi5tYWdpYy50b29sdGlwXCIsXCJwcm9wc1wiOltcIlt+Km5ld0xpbmV+XVt+Km5ld0xpbmV+XVwiLFwiW34qaW5wdXR8JGlkPWVkaXRvcjp0b29sTW9kZUtleUJpbmRpbmc6dG9nZ2xlU2VsZWN0aW9ufCRmb3JtYXQ9WyppbnB1dF1+XVwiXX19fSx7XCJ2YWx1ZVwiOjQsXCJpY29uXCI6XCJkcmFnSWNvblwiLFwidG9vbHRpcFwiOntcInRpdGxlXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5tb2RlU2VsZWN0aW9uLnF1aWNrTW92ZS50aXRsZVwiLFwicHJvcHNcIjpbXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnRvb2xNb2RlS2V5QmluZGluZzpxdWlja01vdmVNb2RlfCRmb3JtYXQ9WyppbnB1dF1+XVwiXX0sXCJkZXNjcmlwdGlvblwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubW9kZVNlbGVjdGlvbi5xdWlja01vdmUudG9vbHRpcFwiLFwicHJvcHNcIjpbXCJbfipuZXdMaW5lfl1bfipuZXdMaW5lfl1cIl19fSxcImVuYWJsZWRcIjpmYWxzZX1dLFwiaGlkZGVuRW50cnlMYWJlbHNcIjp0cnVlfX0se1wiaWRcIjpcImRiYTg5ZTU3LWRkOTItOTI4MS0yMzc0LWJjZjM1MzhmZGY0OVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlRleHRcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6ZmFsc2UsXCJwYW5lSWRcIjpcImNhMjM5NThjLWQyNGEtZGVjMC1hNDg2LTFmYjQwZjFmOTA0OFwiLFwidmFsdWVcIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrTW92ZS5ub3NlbGVjdGlvblwifSxcIm9wdGlvbnNcIjp7XCJib3JkZXJcIjp0cnVlLFwiYWxpZ25tZW50XCI6MH19LHtcImlkXCI6XCJlN2NiNGNiNC0xMTM5LTIzNDktNGU3ZC1hYzY1ZmMzZTViNjFcIixcInBhbmVJZFwiOlwiY2EyMzk1OGMtZDI0YS1kZWMwLWE0ODYtMWZiNDBmMWY5MDQ4XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOmZhbHNlLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlN1YlBhbmVcIn0se1wiaWRcIjpcIjU0MzhkNDhiLWU2NmQtN2ZjNC03OTJhLWNhYWQ1Yzc5MmVmZFwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlZlY3RvcjNcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6ZmFsc2UsXCJwYW5lSWRcIjpcImNhMjM5NThjLWQyNGEtZGVjMC1hNDg2LTFmYjQwZjFmOTA0OFwiLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcIjE3MTVjYWVmLWRmMjItMjdhYS03NDIxLTc4YzQzYzMzZTY2YlwiLFwidmFsdWVcIjp7XCJ4XCI6MCxcInlcIjowLFwielwiOjB9LFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wucXVpY2tNb3ZlLmRpcmVjdGlvbnMuc2V0cG9zaXRpb24udGl0bGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5xdWlja01vdmUuZGlyZWN0aW9ucy5zZXRwb3NpdGlvbi50b29sdGlwXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlLFwiaXNJbnRlZ2VyXCI6ZmFsc2V9fSx7XCJpZFwiOlwiN2RkMmQzNzgtYjg0ZS1kODgzLTdlZjUtZDZjMDBlODBjZWEzXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6QnV0dG9uXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOmZhbHNlLFwicGFuZUlkXCI6XCJjYTIzOTU4Yy1kMjRhLWRlYzAtYTQ4Ni0xZmI0MGYxZjkwNDhcIixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrTW92ZS5kaXJlY3Rpb25zLnNldHBvc2l0aW9uLmNvbW1pdC50aXRsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrTW92ZS5kaXJlY3Rpb25zLnNldHBvc2l0aW9uLmNvbW1pdC50b29sdGlwXCJ9fSx7XCJpZFwiOlwiM2YwNmFjMzQtMmM4MS0wYjg3LTRiMDktYzM4NzJhOGFiMzg3XCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6RGl2aWRlclwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJjYTIzOTU4Yy1kMjRhLWRlYzAtYTQ4Ni0xZmI0MGYxZjkwNDhcIn0se1wiaWRcIjpcIjFiZmQ1MGEzLTE4MWYtYzFmNy00NDhiLWIwOWJhZTk2MzJlZVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJvb2xlYW5cIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiY2EyMzk1OGMtZDI0YS1kZWMwLWE0ODYtMWZiNDBmMWY5MDQ4XCIsXCJ2YWx1ZVwiOmZhbHNlLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcIjJlMTY4OTU5LTk2ZmYtOWYzOC1hYmViLWQ1YjkwNGQ1MDA3OFwiLFwib3B0aW9uc1wiOntcInZhcmlhbnRcIjowLFwidGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5tb2RlU2VsZWN0aW9uLnVzZVNpbXBsZVNlbGVjdGlvbi50aXRsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLm1vZGVTZWxlY3Rpb24udXNlU2ltcGxlU2VsZWN0aW9uLnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2V9fSx7XCJpZFwiOlwiNTU5YTBkMDMtZTZiYS1jOGVkLTBmYWUtNzBkYWI5ODNiY2RlXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VG9nZ2xlR3JvdXBcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiY2EyMzk1OGMtZDI0YS1kZWMwLWE0ODYtMWZiNDBmMWY5MDQ4XCIsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiYjRhNzdiMGQtOGVhZS0wOTkzLTkyM2ItNTM3NDBlZjFlZDE4XCIsXCJ2YWx1ZVwiOi0xLFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wucXVpY2tBY3Rpb24udGl0bGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5xdWlja0FjdGlvbi50b29sdGlwXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlLFwiaXRlbXNcIjpbe1widmFsdWVcIjoxLFwibGFiZWxcIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrQWN0aW9uLmNsZWFyU2VsZWN0aW9uXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOmRlc2VsZWN0U2VsZWN0aW9ufCRmb3JtYXQ9WyppbnB1dF1+XVwiXX0sXCJpY29uXCI6XCJtYXJxdWVlUmVtb3ZlSWNvblwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrQWN0aW9uLmNsZWFyU2VsZWN0aW9uLnRvb2x0aXBcIn0se1widmFsdWVcIjoyLFwibGFiZWxcIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrQWN0aW9uLmZpbGxTZWxlY3Rpb25cIixcInByb3BzXCI6W1wiW34qaW5wdXR8JGlkPWVkaXRvcjp0b29sTW9kZUtleUJpbmRpbmc6ZmlsbFNlbGVjdGlvbnwkZm9ybWF0PVsqaW5wdXRdfl1cIl19LFwiaWNvblwiOlwiZmlsbEljb25cIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5xdWlja0FjdGlvbi5maWxsU2VsZWN0aW9uLnRvb2x0aXBcIn0se1widmFsdWVcIjozLFwibGFiZWxcIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrQWN0aW9uLmRlbGV0ZVNlbGVjdGlvblwiLFwicHJvcHNcIjpbXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnRvb2xNb2RlS2V5QmluZGluZzpkZWxldGV8JGZvcm1hdD1bKmlucHV0XX5dXCJdfSxcImljb25cIjpcInRyYXNoQ2FuSWNvblwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrQWN0aW9uLmRlbGV0ZVNlbGVjdGlvbi50b29sdGlwXCJ9XSxcImhpZGRlbkVudHJ5TGFiZWxzXCI6dHJ1ZX19LHtcImlkXCI6XCIyZDNjMjI1NC1hMWRhLWVjMDQtNmY0ZC1mNWZmYTI2MjM3ODJcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpEaXZpZGVyXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImNhMjM5NThjLWQyNGEtZGVjMC1hNDg2LTFmYjQwZjFmOTA0OFwifSx7XCJpZFwiOlwiNTUzN2E5ZTItMmYzMS1lNWVkLWQzMDUtNWZjMGVjNDNmMTQ2XCIsXCJwYW5lSWRcIjpcImNhMjM5NThjLWQyNGEtZGVjMC1hNDg2LTFmYjQwZjFmOTA0OFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlN1YlBhbmVcIn0se1wiaWRcIjpcImU4ZTNjNTFkLWZmOGMtNTljNC0yYmMyLTJiMDExNmM4NjhkZlwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkRpdmlkZXJcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiY2EyMzk1OGMtZDI0YS1kZWMwLWE0ODYtMWZiNDBmMWY5MDQ4XCJ9LHtcImlkXCI6XCI1M2I3ZWE1OC0zODkyLTY5OTgtNDBjOC0xMjAzMDgwYjY2MThcIixcInBhbmVJZFwiOlwiY2EyMzk1OGMtZDI0YS1kZWMwLWE0ODYtMWZiNDBmMWY5MDQ4XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6U3ViUGFuZVwifSx7XCJpZFwiOlwiMWU3ODYzMzMtYTJmYy0wMWNmLTRlZGUtNjU0MTU3YWNiZjM0XCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6RGl2aWRlclwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJjYTIzOTU4Yy1kMjRhLWRlYzAtYTQ4Ni0xZmI0MGYxZjkwNDhcIn0se1wiaWRcIjpcIjc1OTFlNWI0LTAyMmYtZjFlYS03Y2Y1LWZjZmNkN2NjOWYyMVwiLFwicGFuZUlkXCI6XCJjYTIzOTU4Yy1kMjRhLWRlYzAtYTQ4Ni0xZmI0MGYxZjkwNDhcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdWJQYW5lXCJ9LHtcImlkXCI6XCIyZWI5MmJiMy05YzgwLTZmYjEtOGU1Ni1kMGJmYTIxZmQ2MDdcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpEaXZpZGVyXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImNhMjM5NThjLWQyNGEtZGVjMC1hNDg2LTFmYjQwZjFmOTA0OFwifSx7XCJpZFwiOlwiMzExYWYzYWYtNmUwNC0xZGQ5LTQ4ZjMtM2U4MmYwMWI4Y2I0XCIsXCJwYW5lSWRcIjpcImNhMjM5NThjLWQyNGEtZGVjMC1hNDg2LTFmYjQwZjFmOTA0OFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlN1YlBhbmVcIn1dLFwiaW5mb1Rvb2x0aXBcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnNldHRpbmdzUGFuZS50aXRsZVwiLFwiZGVzY3JpcHRpb25cIjpbXCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wudG9vbFJhaWwuZGVzY3JpcHRpb25cIix7XCJsaW5rXCI6XCJodHRwczovL2FrYS5tcy9CZWRyb2NrRWRpdG9yU2VsZWN0aW9uXCIsXCJ0ZXh0XCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmhlbHAubGVhcm5Nb3JlXCJ9XX0sXCJib3VuZFRvb2xJZFwiOlwiZWRpdG9yOm1vZGFsVG9vbDpzZWxlY3Rpb25cIixcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0HIntcImlkXCI6XCJlN2NiNGNiNC0xMTM5LTIzNDktNGU3ZC1hYzY1ZmMzZTViNjFcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJcIixcInZpc2libGVcIjpmYWxzZSxcInBhcmVudFBhbmVJZFwiOlwiY2EyMzk1OGMtZDI0YS1kZWMwLWE0ODYtMWZiNDBmMWY5MDQ4XCIsXCJjb2xsYXBzZWRcIjp0cnVlLFwiaGFzTWFyZ2luc1wiOmZhbHNlLFwiaGFzRXhwYW5kZXJcIjpmYWxzZSxcIml0ZW1zXCI6W3tcImlkXCI6XCIyZTAxMGVlNS05ZDQwLTEzNjEtMDM1Yi1hMmE0MDRjZjM4MTVcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpEaXZpZGVyXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImU3Y2I0Y2I0LTExMzktMjM0OS00ZTdkLWFjNjVmYzNlNWI2MVwifSx7XCJpZFwiOlwiMzFkYTAzY2ItYmUwYS00YjJjLTBiN2UtMTUxNzc3NTNiYWZiXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VGV4dFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJlN2NiNGNiNC0xMTM5LTIzNDktNGU3ZC1hYzY1ZmMzZTViNjFcIixcInZhbHVlXCI6XCJcIixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrTW92ZS5kaXJlY3Rpb25zLnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wucXVpY2tNb3ZlLmRpcmVjdGlvbnMudG9vbHRpcFwiLFwiYm9yZGVyXCI6ZmFsc2UsXCJhbGlnbm1lbnRcIjowfX0se1wiaWRcIjpcImZmMTJiMzA2LTcwYjMtZWJkYS0zNGIyLWY5ZmRhYWI4MGE0YlwiLFwicGFuZUlkXCI6XCJlN2NiNGNiNC0xMTM5LTIzNDktNGU3ZC1hYzY1ZmMzZTViNjFcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdWJQYW5lXCJ9XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0cIntcImlkXCI6XCJmZjEyYjMwNi03MGIzLWViZGEtMzRiMi1mOWZkYWFiODBhNGJcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJcIixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJlN2NiNGNiNC0xMTM5LTIzNDktNGU3ZC1hYzY1ZmMzZTViNjFcIixcImNvbGxhcHNlZFwiOmZhbHNlLFwibGF5b3V0XCI6MixcImxheW91dEFsaWdubWVudFwiOjAsXCJoYXNFeHBhbmRlclwiOmZhbHNlLFwiaXRlbXNcIjpbe1wiaWRcIjpcIjhjM2YwNjExLTkzNzYtNDA1Yi05YmE2LWNmOWYzYjk1OTEyM1wiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJ1dHRvblwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJmZjEyYjMwNi03MGIzLWViZGEtMzRiMi1mOWZkYWFiODBhNGJcIixcIm9wdGlvbnNcIjp7XCJ0b29sdGlwXCI6e1widGl0bGVcIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrTW92ZS5kaXJlY3Rpb25zLmxlZnQudGl0bGVcIixcInByb3BzXCI6W1wiW34qaW5wdXR8JGlkPWVkaXRvcjpzZWxlY3Rpb25Ub29sOnF1aWNrTW92ZTpudWRnZTpsZWZ0fCRmb3JtYXQ9WyppbnB1dF1+XVwiXX0sXCJkZXNjcmlwdGlvblwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrTW92ZS5kaXJlY3Rpb25zLmxlZnQudG9vbHRpcFwifSxcImljb25cIjpcInBhY2s6Ly90ZXh0dXJlcy9lZGl0b3IvQXJyb3ctTGVmdC5wbmc/ZmlsdGVyaW5nPXBvaW50XCIsXCJzaHJpbmtUb0ljb25cIjp0cnVlfX0se1wiaWRcIjpcImI2Mzg0ZTFkLWZjNmQtODE5OS1lNTY3LTUwYzYxMzhhMzRhYlwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJ1dHRvblwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJmZjEyYjMwNi03MGIzLWViZGEtMzRiMi1mOWZkYWFiODBhNGJcIixcIm9wdGlvbnNcIjp7XCJ0b29sdGlwXCI6e1widGl0bGVcIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrTW92ZS5kaXJlY3Rpb25zLnJpZ2h0LnRpdGxlXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6c2VsZWN0aW9uVG9vbDpxdWlja01vdmU6bnVkZ2U6cmlnaHR8JGZvcm1hdD1bKmlucHV0XX5dXCJdfSxcImRlc2NyaXB0aW9uXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wucXVpY2tNb3ZlLmRpcmVjdGlvbnMucmlnaHQudG9vbHRpcFwifSxcImljb25cIjpcInBhY2s6Ly90ZXh0dXJlcy9lZGl0b3IvQXJyb3ctUmlnaHQucG5nP2ZpbHRlcmluZz1wb2ludFwiLFwic2hyaW5rVG9JY29uXCI6dHJ1ZX19LHtcImlkXCI6XCI3YWRkNzY2Ny03M2NlLWIyMzgtYWM4Mi03ZTRjMjdmM2Q1MzFcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCdXR0b25cIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiZmYxMmIzMDYtNzBiMy1lYmRhLTM0YjItZjlmZGFhYjgwYTRiXCIsXCJvcHRpb25zXCI6e1widG9vbHRpcFwiOntcInRpdGxlXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5xdWlja01vdmUuZGlyZWN0aW9ucy5mb3J3YXJkLnRpdGxlXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6c2VsZWN0aW9uVG9vbDpxdWlja01vdmU6bnVkZ2U6Zm9yd2FyZHwkZm9ybWF0PVsqaW5wdXRdfl1cIl19LFwiZGVzY3JpcHRpb25cIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5xdWlja01vdmUuZGlyZWN0aW9ucy5mb3J3YXJkLnRvb2x0aXBcIn0sXCJpY29uXCI6XCJwYWNrOi8vdGV4dHVyZXMvZWRpdG9yL0Fycm93LVVwLUxlZnQucG5nP2ZpbHRlcmluZz1wb2ludFwiLFwic2hyaW5rVG9JY29uXCI6dHJ1ZX19LHtcImlkXCI6XCI2OWFkNWMwOS1lYjM4LTE1NWMtYjY1ZC0wNWZmNjE1NjdmM2NcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCdXR0b25cIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiZmYxMmIzMDYtNzBiMy1lYmRhLTM0YjItZjlmZGFhYjgwYTRiXCIsXCJvcHRpb25zXCI6e1widG9vbHRpcFwiOntcInRpdGxlXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5xdWlja01vdmUuZGlyZWN0aW9ucy5iYWNrd2FyZC50aXRsZVwiLFwicHJvcHNcIjpbXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnNlbGVjdGlvblRvb2w6cXVpY2tNb3ZlOm51ZGdlOmJhY2t3YXJkfCRmb3JtYXQ9WyppbnB1dF1+XVwiXX0sXCJkZXNjcmlwdGlvblwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrTW92ZS5kaXJlY3Rpb25zLmJhY2t3YXJkLnRvb2x0aXBcIn0sXCJpY29uXCI6XCJwYWNrOi8vdGV4dHVyZXMvZWRpdG9yL0Fycm93LURvd24tUmlnaHQucG5nP2ZpbHRlcmluZz1wb2ludFwiLFwic2hyaW5rVG9JY29uXCI6dHJ1ZX19LHtcImlkXCI6XCI4ZTZmNDIyMi0zZTcwLTU4ZTItYTJiMC1iYTg3YjVhOGQwOTNcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCdXR0b25cIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiZmYxMmIzMDYtNzBiMy1lYmRhLTM0YjItZjlmZGFhYjgwYTRiXCIsXCJvcHRpb25zXCI6e1widG9vbHRpcFwiOntcInRpdGxlXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5xdWlja01vdmUuZGlyZWN0aW9ucy51cC50aXRsZVwiLFwicHJvcHNcIjpbXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnNlbGVjdGlvblRvb2w6cXVpY2tNb3ZlOm51ZGdlOnVwfCRmb3JtYXQ9WyppbnB1dF1+XVwiXX0sXCJkZXNjcmlwdGlvblwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrTW92ZS5kaXJlY3Rpb25zLnVwLnRvb2x0aXBcIn0sXCJpY29uXCI6XCJwYWNrOi8vdGV4dHVyZXMvZWRpdG9yL0Fycm93LVVwLnBuZz9maWx0ZXJpbmc9cG9pbnRcIixcInNocmlua1RvSWNvblwiOnRydWV9fSx7XCJpZFwiOlwiNDFlMjA1NmQtMmIyZi05MTk2LTJmZTgtMmFhZDg4ZjE3NTc5XCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6QnV0dG9uXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImZmMTJiMzA2LTcwYjMtZWJkYS0zNGIyLWY5ZmRhYWI4MGE0YlwiLFwib3B0aW9uc1wiOntcInRvb2x0aXBcIjp7XCJ0aXRsZVwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wucXVpY2tNb3ZlLmRpcmVjdGlvbnMuZG93bi50aXRsZVwiLFwicHJvcHNcIjpbXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnNlbGVjdGlvblRvb2w6cXVpY2tNb3ZlOm51ZGdlOmRvd258JGZvcm1hdD1bKmlucHV0XX5dXCJdfSxcImRlc2NyaXB0aW9uXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wucXVpY2tNb3ZlLmRpcmVjdGlvbnMuZG93bi50b29sdGlwXCJ9LFwiaWNvblwiOlwicGFjazovL3RleHR1cmVzL2VkaXRvci9BcnJvdy1Eb3duLnBuZz9maWx0ZXJpbmc9cG9pbnRcIixcInNocmlua1RvSWNvblwiOnRydWV9fV0sXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0MIntcImlkXCI6XCI1NTM3YTllMi0yZjMxLWU1ZWQtZDMwNS01ZmMwZWM0M2YxNDZcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJIaWRkZW4gVm9sdW1lIFRyaW0gQWN0aW9uIFBhbmVcIixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJjYTIzOTU4Yy1kMjRhLWRlYzAtYTQ4Ni0xZmI0MGYxZjkwNDhcIixcImNvbGxhcHNlZFwiOmZhbHNlLFwiaGFzRXhwYW5kZXJcIjpmYWxzZSxcIml0ZW1zXCI6W3tcImlkXCI6XCJhNDhmYzA1ZC00YzFlLTZkMmYtMjJhZi01MDhmN2M0Mjk1NzVcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpUb2dnbGVHcm91cFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCI1NTM3YTllMi0yZjMxLWU1ZWQtZDMwNS01ZmMwZWM0M2YxNDZcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCIyMzg4YTBkNC0yNDVkLWJmYmEtOTFiNi1hNmU0NGZlY2U5YTlcIixcInZhbHVlXCI6LTEsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC50cmltQWN0aW9uLnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wudHJpbUFjdGlvbi50b29sdGlwXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlLFwiaXRlbXNcIjpbe1widmFsdWVcIjoxLFwibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC50cmltQWN0aW9uLnRyaW1Wb2x1bWVcIixcImljb25cIjpcIm9iamVjdEljb25cIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC50cmltQWN0aW9uLnRyaW1Wb2x1bWUudG9vbHRpcFwifSx7XCJ2YWx1ZVwiOjIsXCJsYWJlbFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnRyaW1BY3Rpb24ucmVtb3ZlQWlyXCIsXCJpY29uXCI6XCJzY2FsZUljb25cIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC50cmltQWN0aW9uLnJlbW92ZUFpci50b29sdGlwXCJ9LHtcInZhbHVlXCI6MyxcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wudHJpbUFjdGlvbi5zaHJpbmtXcmFwXCIsXCJpY29uXCI6XCJtYXJxdWVlTmV3SWNvblwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnRyaW1BY3Rpb24uc2hyaW5rV3JhcC50b29sdGlwXCJ9LHtcInZhbHVlXCI6NCxcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wudHJpbUFjdGlvbi50cmltSG9sbG93XCIsXCJpY29uXCI6XCJjdWJlSG9sbG93SWNvblwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnRyaW1BY3Rpb24udHJpbUhvbGxvdy50b29sdGlwXCJ9XSxcImhpZGRlbkVudHJ5TGFiZWxzXCI6dHJ1ZX19LHtcImlkXCI6XCIyMzI2ZmE2Mi00MTAzLTU2MWMtZmJlMS04NTVhNDI5M2U4ODBcIixcInBhbmVJZFwiOlwiNTUzN2E5ZTItMmYzMS1lNWVkLWQzMDUtNWZjMGVjNDNmMTQ2XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6U3ViUGFuZVwifV0sXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0NIntcImlkXCI6XCIyMzI2ZmE2Mi00MTAzLTU2MWMtZmJlMS04NTVhNDI5M2U4ODBcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wudHJpbUFjdGlvbi50cmltVm9sdW1lLlNldHRpbmdzUGFuZS50aXRsZVwiLFwidmlzaWJsZVwiOnRydWUsXCJwYXJlbnRQYW5lSWRcIjpcIjU1MzdhOWUyLTJmMzEtZTVlZC1kMzA1LTVmYzBlYzQzZjE0NlwiLFwiY29sbGFwc2VkXCI6dHJ1ZSxcImhhc01hcmdpbnNcIjpmYWxzZSxcImhhc0V4cGFuZGVyXCI6dHJ1ZSxcImluZm9Ub29sdGlwXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC50cmltQWN0aW9uLnRyaW1Wb2x1bWUuU2V0dGluZ3NQYW5lLnRpdGxlXCIsXCJkZXNjcmlwdGlvblwiOltcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC50cmltQWN0aW9uLnRyaW1Wb2x1bWUuU2V0dGluZ3NQYW5lLnRvb2x0aXBcIl19LFwiaXRlbXNcIjpbe1wiaWRcIjpcIjU0YjVhMDM5LTNhNGUtMzkxNy01MDE0LWZjZGMxNGFjYjlhOVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJvb2xlYW5cIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiMjMyNmZhNjItNDEwMy01NjFjLWZiZTEtODU1YTQyOTNlODgwXCIsXCJ2YWx1ZVwiOnRydWUsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiODJjY2JjM2MtYzlhMy1jYTI2LTM4YmQtZjM2ZDFlZWJjMTM1XCIsXCJvcHRpb25zXCI6e1widmFyaWFudFwiOjEsXCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnRyaW1BY3Rpb24udHJpbVZvbHVtZS5TZXR0aW5nc1BhbmUuaWdub3JlTGlxdWlkXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wudHJpbUFjdGlvbi50cmltVm9sdW1lLlNldHRpbmdzUGFuZS5pZ25vcmVMaXF1aWQudG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZX19LHtcImlkXCI6XCJmOGQ5MDk0OC00YjM0LWQxYzItYzViMy00OTA3YTA0ZTA3MjBcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCb29sZWFuXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcIjIzMjZmYTYyLTQxMDMtNTYxYy1mYmUxLTg1NWE0MjkzZTg4MFwiLFwidmFsdWVcIjp0cnVlLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcIjU3ZGYyZTU0LTMwOWItZmYzNy02YWVmLWRiOTQ3NzIxNDNmZFwiLFwib3B0aW9uc1wiOntcInZhcmlhbnRcIjoxLFwidGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC50cmltQWN0aW9uLnRyaW1Wb2x1bWUuU2V0dGluZ3NQYW5lLm9ubHlDb2xsaWRhYmxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wudHJpbUFjdGlvbi50cmltVm9sdW1lLlNldHRpbmdzUGFuZS5vbmx5Q29sbGlkYWJsZS50b29sdGlwXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlfX0se1wiaWRcIjpcImUyY2VjZDk5LWU2NDItMzc3Ni04YzU4LWQ0MDdiMDUwZjUzZVwiLFwicGFuZUlkXCI6XCIyMzI2ZmE2Mi00MTAzLTU2MWMtZmJlMS04NTVhNDI5M2U4ODBcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdWJQYW5lXCJ9XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0PIntcImlkXCI6XCJlMmNlY2Q5OS1lNjQyLTM3NzYtOGM1OC1kNDA3YjA1MGY1M2VcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLkJsb2NrTWFza0NvbnRyb2wudHJpbS5yb290UGFuZS50aXRsZVwiLFwidmlzaWJsZVwiOnRydWUsXCJwYXJlbnRQYW5lSWRcIjpcIjIzMjZmYTYyLTQxMDMtNTYxYy1mYmUxLTg1NWE0MjkzZTg4MFwiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJoYXNFeHBhbmRlclwiOmZhbHNlLFwiaXRlbXNcIjpbe1wiaWRcIjpcIjMxNDc5YmYyLTZhMWQtNTA4My1mMmI5LWJhMTUxYzYxOWRjZlwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlRvZ2dsZUdyb3VwXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImUyY2VjZDk5LWU2NDItMzc3Ni04YzU4LWQ0MDdiMDUwZjUzZVwiLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcImFmOTU2MGQyLTU2MGYtZGQzMC02NzNiLWRmZmM0ZTJiNzYxMFwiLFwidmFsdWVcIjowLFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLkJsb2NrTWFza0NvbnRyb2wudHJpbS50b2dnbGVHcm91cC50aXRsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5CbG9ja01hc2tDb250cm9sLnRyaW0udG9nZ2xlR3JvdXAudG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZSxcIml0ZW1zXCI6W3tcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLkJsb2NrTWFza0NvbnRyb2wudHJpbS50b2dnbGVHcm91cC5pdGVtLmRpc2FibGVkLmxhYmVsXCIsXCJ2YWx1ZVwiOjAsXCJpY29uXCI6XCJzcXVhcmVJY29uXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLkJsb2NrTWFza0NvbnRyb2wudHJpbS50b2dnbGVHcm91cC5pdGVtLmRpc2FibGVkLnRvb2x0aXBcIn0se1wibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IuQmxvY2tNYXNrQ29udHJvbC50cmltLnRvZ2dsZUdyb3VwLml0ZW0ubWFzay5sYWJlbFwiLFwidmFsdWVcIjoxLFwiaWNvblwiOlwicGFjazovL3RleHR1cmVzL2VkaXRvci9tYXNrLnBuZ1wiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5CbG9ja01hc2tDb250cm9sLnRyaW0udG9nZ2xlR3JvdXAuaXRlbS5tYXNrLnRvb2x0aXBcIn0se1wibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IuQmxvY2tNYXNrQ29udHJvbC50cmltLnRvZ2dsZUdyb3VwLml0ZW0ucmVwbGFjZS5sYWJlbFwiLFwidmFsdWVcIjoyLFwiaWNvblwiOlwicGFjazovL3RleHR1cmVzL2VkaXRvci9yZXBsYWNlLnBuZ1wiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5CbG9ja01hc2tDb250cm9sLnRyaW0udG9nZ2xlR3JvdXAuaXRlbS5yZXBsYWNlLnRvb2x0aXBcIn1dLFwiaGlkZGVuRW50cnlMYWJlbHNcIjp0cnVlfX0se1wiaWRcIjpcImFmYzhjNTViLWM5MzItMjM2NS0yM2Q1LTg3YjllMjc0MWJmZlwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJsb2NrTGlzdFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjpmYWxzZSxcInBhbmVJZFwiOlwiZTJjZWNkOTktZTY0Mi0zNzc2LThjNTgtZDQwN2IwNTBmNTNlXCIsXCJ2YWx1ZVwiOltcImFpclwiXSxcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCJhODM3ZjJmNS1mMTgyLWVkOWUtNTU2NC04MmMzOWE4MTA3NjJcIixcIm9wdGlvbnNcIjp7fX0se1wiaWRcIjpcIjJjZjI1ZGQ1LTg5NjktZDk0Zi1kMmFmLWYyYjk2NmU3ZmQ4NlwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJsb2NrTGlzdFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjpmYWxzZSxcInBhbmVJZFwiOlwiZTJjZWNkOTktZTY0Mi0zNzc2LThjNTgtZDQwN2IwNTBmNTNlXCIsXCJ2YWx1ZVwiOltcImFpclwiXSxcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCI0ODE1OTk5Ny0yYzYwLTc4NWItYWE5Mi0xYjc2YmJmMDg3ZjZcIixcIm9wdGlvbnNcIjp7fX1dLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0CIntcImlkXCI6XCI1M2I3ZWE1OC0zODkyLTY5OTgtNDBjOC0xMjAzMDgwYjY2MThcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJIaWRkZW4gQ3Vyc29yIENvbnRyb2wgSG9sZGVyIFBhbmVcIixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJjYTIzOTU4Yy1kMjRhLWRlYzAtYTQ4Ni0xZmI0MGYxZjkwNDhcIixcImNvbGxhcHNlZFwiOmZhbHNlLFwiaGFzRXhwYW5kZXJcIjpmYWxzZSxcIml0ZW1zXCI6W10sXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0MIntcImlkXCI6XCI3NTkxZTViNC0wMjJmLWYxZWEtN2NmNS1mY2ZjZDdjYzlmMjFcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wuYmxvY2tNYW5pZmVzdC50aXRsZVwiLFwidmlzaWJsZVwiOnRydWUsXCJwYXJlbnRQYW5lSWRcIjpcImNhMjM5NThjLWQyNGEtZGVjMC1hNDg2LTFmYjQwZjFmOTA0OFwiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJoYXNNYXJnaW5zXCI6dHJ1ZSxcImhhc0V4cGFuZGVyXCI6dHJ1ZSxcImluZm9Ub29sdGlwXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5ibG9ja01hbmlmZXN0LnRpdGxlXCIsXCJkZXNjcmlwdGlvblwiOltcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5ibG9ja01hbmlmZXN0LnRvb2x0aXBcIl19LFwiaXRlbXNcIjpbe1wiaWRcIjpcIjA0YTE5NmM2LTFiYjktNGIzOC01MGNiLTk5OTJlZGFjNmMzMVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJ1dHRvblwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCI3NTkxZTViNC0wMjJmLWYxZWEtN2NmNS1mY2ZjZDdjYzlmMjFcIixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmJsb2NrTWFuaWZlc3QuYnV0dG9uLmdlbmVyYXRlTWFuaWZlc3QudGl0bGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5ibG9ja01hbmlmZXN0LmJ1dHRvbi5nZW5lcmF0ZU1hbmlmZXN0LnRvb2x0aXBcIn19LHtcImlkXCI6XCI0NWZjZTIyNS00ZmQzLTRiNTMtNTRiZS1mNjhiYjRiZmQ0NzlcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpQcm9ncmVzc0luZGljYXRvclwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjpmYWxzZSxcInBhbmVJZFwiOlwiNzU5MWU1YjQtMDIyZi1mMWVhLTdjZjUtZmNmY2Q3Y2M5ZjIxXCIsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5ibG9ja01hbmlmZXN0LnByb2dyZXNzSW5kaWNhdG9yLmdlbmVyYXRpbmdNYW5pZmVzdFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZSxcInZhcmlhbnRcIjoxLFwicHJvZ3Jlc3NcIjowfX0se1wiaWRcIjpcImIxNTRlNmI1LWMxYjAtOWUwNi1hNTVmLWNlNWE5ZTk1NDZhMlwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJsb2NrVGFibGVcIixcImVuYWJsZVwiOmZhbHNlLFwidmlzaWJsZVwiOmZhbHNlLFwicGFuZUlkXCI6XCI3NTkxZTViNC0wMjJmLWYxZWEtN2NmNS1mY2ZjZDdjYzlmMjFcIixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmJsb2NrTWFuaWZlc3QuYmxvY2tUYWJsZS50aXRsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLmJsb2NrTWFuaWZlc3QuYmxvY2tUYWJsZS50b29sdGlwXCIsXCJibG9ja1RhYmxlSXRlbXNcIjpbXX19XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0FIntcImlkXCI6XCIzMTFhZjNhZi02ZTA0LTFkZDktNDhmMy0zZTgyZjAxYjhjYjRcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJIaWRkZW4gTW9kZSBIb2xkZXIgUGFuZVwiLFwidmlzaWJsZVwiOnRydWUsXCJwYXJlbnRQYW5lSWRcIjpcImNhMjM5NThjLWQyNGEtZGVjMC1hNDg2LTFmYjQwZjFmOTA0OFwiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJoYXNFeHBhbmRlclwiOmZhbHNlLFwiaXRlbXNcIjpbe1wiaWRcIjpcIjhiOTU3YzNjLTFhZjktNzkxZi1hMTU3LTdjZWM5ZjI2ZmRlZlwiLFwicGFuZUlkXCI6XCIzMTFhZjNhZi02ZTA0LTFkZDktNDhmMy0zZTgyZjAxYjhjYjRcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdWJQYW5lXCJ9LHtcImlkXCI6XCJjNzQzMTRiNy0wOWU3LTA2YmYtOWYzNC1kOWJiMTRjMGI5OTRcIixcInBhbmVJZFwiOlwiMzExYWYzYWYtNmUwNC0xZGQ5LTQ4ZjMtM2U4MmYwMWI4Y2I0XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6U3ViUGFuZVwifSx7XCJpZFwiOlwiYzg0ODExNTItZDU5ZC1jZGI5LWQxMzYtYzQwYWM3MTJmNWUzXCIsXCJwYW5lSWRcIjpcIjMxMWFmM2FmLTZlMDQtMWRkOS00OGYzLTNlODJmMDFiOGNiNFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjpmYWxzZSxcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdWJQYW5lXCJ9XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0EIntcImlkXCI6XCI4Yjk1N2MzYy0xYWY5LTc5MWYtYTE1Ny03Y2VjOWYyNmZkZWZcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubWFycXVlZS50aXRsZVwiLFwidmlzaWJsZVwiOnRydWUsXCJwYXJlbnRQYW5lSWRcIjpcIjMxMWFmM2FmLTZlMDQtMWRkOS00OGYzLTNlODJmMDFiOGNiNFwiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJoYXNNYXJnaW5zXCI6ZmFsc2UsXCJpbmZvVG9vbHRpcFwiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubWFycXVlZS50aXRsZVwiLFwiZGVzY3JpcHRpb25cIjpbXCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubWFycXVlZVBhbmUudG9vbHRpcFwiXX0sXCJpdGVtc1wiOlt7XCJpZFwiOlwiYmIxZmI3YjEtNDgxNy02Mzc5LTk4Y2MtOGM3NzVjZjk4YjBiXCIsXCJwYW5lSWRcIjpcIjhiOTU3YzNjLTFhZjktNzkxZi1hMTU3LTdjZWM5ZjI2ZmRlZlwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlN1YlBhbmVcIn1dLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0LIntcImlkXCI6XCJiYjFmYjdiMS00ODE3LTYzNzktOThjYy04Yzc3NWNmOThiMGJcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wudHJhbnNmb3JtUGFuZS50aXRsZVwiLFwidmlzaWJsZVwiOnRydWUsXCJwYXJlbnRQYW5lSWRcIjpcIjhiOTU3YzNjLTFhZjktNzkxZi1hMTU3LTdjZWM5ZjI2ZmRlZlwiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJpbmZvVG9vbHRpcFwiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wudHJhbnNmb3JtUGFuZS50aXRsZVwiLFwiZGVzY3JpcHRpb25cIjpbXCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wudHJhbnNmb3JtUGFuZS50b29sdGlwXCJdfSxcIml0ZW1zXCI6W3tcImlkXCI6XCIyNzEyOTBhMy1iMmZkLWM2NjMtNjgzMi05NjUzNGI5MTUyMDBcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpWZWN0b3IzXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImJiMWZiN2IxLTQ4MTctNjM3OS05OGNjLThjNzc1Y2Y5OGIwYlwiLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcIjFjYjM4OTAxLTFkODYtNjZhYy01MmViLTVmODUyNjY2ZDgzOVwiLFwidmFsdWVcIjp7XCJ4XCI6MCxcInlcIjowLFwielwiOjB9LFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wudHJhbnNmb3JtUGFuZS5vcmlnaW5cIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC50cmFuc2Zvcm1QYW5lLm9yaWdpbi50b29sdGlwXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlLFwiaXNJbnRlZ2VyXCI6ZmFsc2UsXCJtYXhYXCI6MzAwMDAwLFwibWF4WVwiOjMyMCxcIm1heFpcIjozMDAwMDAsXCJtaW5YXCI6LTMwMDAwMCxcIm1pbllcIjotNjQsXCJtaW5aXCI6LTMwMDAwMH19LHtcImlkXCI6XCJkMmU2OTk0YS02ZjI4LTRjYjctMTQxNy0zOTcyOGFmMjIyNTRcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpWZWN0b3IzXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImJiMWZiN2IxLTQ4MTctNjM3OS05OGNjLThjNzc1Y2Y5OGIwYlwiLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcImE1NTNmNzc0LWFkYzMtYTQ0ZC0zNzRlLWYzNWIwOWJmNDFlY1wiLFwidmFsdWVcIjp7XCJ4XCI6MSxcInlcIjoxLFwielwiOjF9LFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wudHJhbnNmb3JtUGFuZS5zaXplXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wudHJhbnNmb3JtUGFuZS5zaXplLnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJpc0ludGVnZXJcIjpmYWxzZSxcIm1heFhcIjoxMDI0LFwibWF4WVwiOjEwMjQsXCJtYXhaXCI6MTAyNCxcIm1pblhcIjoxLFwibWluWVwiOjEsXCJtaW5aXCI6MX19XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0BIntcImlkXCI6XCJjNzQzMTRiNy0wOWU3LTA2YmYtOWYzNC1kOWJiMTRjMGI5OTRcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJOT19JRFwiLFwidmlzaWJsZVwiOnRydWUsXCJwYXJlbnRQYW5lSWRcIjpcIjMxMWFmM2FmLTZlMDQtMWRkOS00OGYzLTNlODJmMDFiOGNiNFwiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJoYXNNYXJnaW5zXCI6ZmFsc2UsXCJoYXNFeHBhbmRlclwiOmZhbHNlLFwiaXRlbXNcIjpbXSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0FIntcImlkXCI6XCJjODQ4MTE1Mi1kNTlkLWNkYjktZDEzNi1jNDBhYzcxMmY1ZTNcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJOT19JRFwiLFwidmlzaWJsZVwiOmZhbHNlLFwicGFyZW50UGFuZUlkXCI6XCIzMTFhZjNhZi02ZTA0LTFkZDktNDhmMy0zZTgyZjAxYjhjYjRcIixcImNvbGxhcHNlZFwiOmZhbHNlLFwiaGFzTWFyZ2luc1wiOmZhbHNlLFwiaGFzRXhwYW5kZXJcIjpmYWxzZSxcIml0ZW1zXCI6W3tcImlkXCI6XCJmMzQxN2IyOS0yOWRiLWUwOTYtYzBmZC0yNmM1M2YwZmI0MmJcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpOdW1iZXJcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiYzg0ODExNTItZDU5ZC1jZGI5LWQxMzYtYzQwYWM3MTJmNWUzXCIsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiZGU1MDc4MTUtNTg3Yi0yMWU0LTgyZjYtYjNhNjliMzRkNWJjXCIsXCJ2YWx1ZVwiOjE2LFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubWFnaWNTZWxlY3QucmFkaXVzLnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubWFnaWNTZWxlY3QucmFkaXVzLnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJ2YXJpYW50XCI6MSxcIm1pblwiOjEsXCJtYXhcIjo1MCxcImlzSW50ZWdlclwiOnRydWV9fV0sXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0EIntcImlkXCI6XCJmYjIzZmEzNC0wYTFhLTQ5ZGYtNzc2ZS1mZWFmMDkyOGUwOThcIixcInBhbmVUeXBlXCI6MSxcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmJydXNoUGFpbnQudGl0bGVcIixcInZpc2libGVcIjpmYWxzZSxcIml0ZW1zXCI6W10sXCJpbmZvVG9vbHRpcFwiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmJydXNoUGFpbnQudGl0bGVcIixcImRlc2NyaXB0aW9uXCI6W3tcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmJydXNoUGFpbnQudG9vbC50b29sdGlwXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnRvZ2dsZVBlbmNpbEJydXNoTW9kZXwkZm9ybWF0PVsqaW5wdXRdfl1cIl19LHtcImxpbmtcIjpcImh0dHBzOi8vYWthLm1zL0JlZHJvY2tFZGl0b3JCcnVzaFwiLFwidGV4dFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5oZWxwLmxlYXJuTW9yZVwifV19LFwiYm91bmRUb29sSWRcIjpcImVkaXRvcjptb2RhbFRvb2w6YnJ1c2hQYWludGVyXCIsXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf1IIntcImlkXCI6XCI1YTZhZDA1NC1jYzkxLWQ3MzYtNGVhZC02MTFkMWRiZmM4Y2VcIixcInBhbmVUeXBlXCI6MSxcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC50b29sLnRpdGxlXCIsXCJ2aXNpYmxlXCI6ZmFsc2UsXCJpdGVtc1wiOlt7XCJpZFwiOlwiOWFkZGFjOWUtMTY1NC1kMDNkLWUyN2EtMDUwOWVjM2U5YjlmXCIsXCJwYW5lSWRcIjpcIjVhNmFkMDU0LWNjOTEtZDczNi00ZWFkLTYxMWQxZGJmYzhjZVwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlN1YlBhbmVcIn0se1wiaWRcIjpcIjFjZDUxZTEyLWNhNjEtMDQ0My1lNWIxLThiOTJiY2RkN2NmZFwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkNvbWJvQm94XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOmZhbHNlLFwicGFuZUlkXCI6XCI1YTZhZDA1NC1jYzkxLWQ3MzYtNGVhZC02MTFkMWRiZmM4Y2VcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCIwM2M5ZmI5Yi01YjFjLThlOWUtZGM5NC02ODIxZjk2NGJmZjVcIixcInZhbHVlXCI6XCJhY2FjaWFfZG9vclwiLFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5kcmF3dHlwZS5vYmplY3RwaWNrZXIudGl0bGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3IucGVuY2lsLmRyYXd0eXBlLm9iamVjdHBpY2tlci50b29sdGlwXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlLFwiZGF0YVR5cGVcIjowLFwiZGVmYXVsdFZhbHVlXCI6XCJhY2FjaWFfZG9vclwiLFwiZW50cmllc1wiOlt7XCJ2YWx1ZVwiOlwiYWNhY2lhX2Rvb3JcIixcImxhYmVsXCI6XCJpdGVtLmFjYWNpYV9kb29yLm5hbWVcIn0se1widmFsdWVcIjpcImJhbWJvb19kb29yXCIsXCJsYWJlbFwiOlwiaXRlbS5iYW1ib29fZG9vci5uYW1lXCJ9LHtcInZhbHVlXCI6XCJiaXJjaF9kb29yXCIsXCJsYWJlbFwiOlwiaXRlbS5iaXJjaF9kb29yLm5hbWVcIn0se1widmFsdWVcIjpcImNoZXJyeV9kb29yXCIsXCJsYWJlbFwiOlwiaXRlbS5jaGVycnlfZG9vci5uYW1lXCJ9LHtcInZhbHVlXCI6XCJjb3BwZXJfZG9vclwiLFwibGFiZWxcIjpcIml0ZW0uY29wcGVyX2Rvb3IubmFtZVwifSx7XCJ2YWx1ZVwiOlwiY3JpbXNvbl9kb29yXCIsXCJsYWJlbFwiOlwiaXRlbS5jcmltc29uX2Rvb3IubmFtZVwifSx7XCJ2YWx1ZVwiOlwiZGFya19vYWtfZG9vclwiLFwibGFiZWxcIjpcIml0ZW0uZGFya19vYWtfZG9vci5uYW1lXCJ9LHtcInZhbHVlXCI6XCJleHBvc2VkX2NvcHBlcl9kb29yXCIsXCJsYWJlbFwiOlwiaXRlbS5leHBvc2VkX2NvcHBlcl9kb29yLm5hbWVcIn0se1widmFsdWVcIjpcImlyb25fZG9vclwiLFwibGFiZWxcIjpcIml0ZW0uaXJvbl9kb29yLm5hbWVcIn0se1widmFsdWVcIjpcImp1bmdsZV9kb29yXCIsXCJsYWJlbFwiOlwiaXRlbS5qdW5nbGVfZG9vci5uYW1lXCJ9LHtcInZhbHVlXCI6XCJtYW5ncm92ZV9kb29yXCIsXCJsYWJlbFwiOlwiaXRlbS5tYW5ncm92ZV9kb29yLm5hbWVcIn0se1widmFsdWVcIjpcIm94aWRpemVkX2NvcHBlcl9kb29yXCIsXCJsYWJlbFwiOlwiaXRlbS5veGlkaXplZF9jb3BwZXJfZG9vci5uYW1lXCJ9LHtcInZhbHVlXCI6XCJwYWxlX29ha19kb29yXCIsXCJsYWJlbFwiOlwiaXRlbS5wYWxlX29ha19kb29yLm5hbWVcIn0se1widmFsdWVcIjpcInNwcnVjZV9kb29yXCIsXCJsYWJlbFwiOlwiaXRlbS5zcHJ1Y2VfZG9vci5uYW1lXCJ9LHtcInZhbHVlXCI6XCJ3YXJwZWRfZG9vclwiLFwibGFiZWxcIjpcIml0ZW0ud2FycGVkX2Rvb3IubmFtZVwifSx7XCJ2YWx1ZVwiOlwid2F4ZWRfY29wcGVyX2Rvb3JcIixcImxhYmVsXCI6XCJpdGVtLndheGVkX2NvcHBlcl9kb29yLm5hbWVcIn0se1widmFsdWVcIjpcIndheGVkX2V4cG9zZWRfY29wcGVyX2Rvb3JcIixcImxhYmVsXCI6XCJpdGVtLndheGVkX2V4cG9zZWRfY29wcGVyX2Rvb3IubmFtZVwifSx7XCJ2YWx1ZVwiOlwid2F4ZWRfb3hpZGl6ZWRfY29wcGVyX2Rvb3JcIixcImxhYmVsXCI6XCJpdGVtLndheGVkX294aWRpemVkX2NvcHBlcl9kb29yLm5hbWVcIn0se1widmFsdWVcIjpcIndheGVkX3dlYXRoZXJlZF9jb3BwZXJfZG9vclwiLFwibGFiZWxcIjpcIml0ZW0ud2F4ZWRfd2VhdGhlcmVkX2NvcHBlcl9kb29yLm5hbWVcIn0se1widmFsdWVcIjpcIndlYXRoZXJlZF9jb3BwZXJfZG9vclwiLFwibGFiZWxcIjpcIml0ZW0ud2VhdGhlcmVkX2NvcHBlcl9kb29yLm5hbWVcIn0se1widmFsdWVcIjpcIndvb2Rlbl9kb29yXCIsXCJsYWJlbFwiOlwiaXRlbS53b29kZW5fZG9vci5uYW1lXCJ9LHtcInZhbHVlXCI6XCJiZWRcIixcImxhYmVsXCI6XCJpdGVtLmJlZC53aGl0ZS5uYW1lXCJ9LHtcInZhbHVlXCI6XCJiZWQ6MTJcIixcImxhYmVsXCI6XCJpdGVtLmJlZC5icm93bi5uYW1lXCJ9LHtcInZhbHVlXCI6XCJiZWQ6MVwiLFwibGFiZWxcIjpcIml0ZW0uYmVkLm9yYW5nZS5uYW1lXCJ9LHtcInZhbHVlXCI6XCJiZWQ6OFwiLFwibGFiZWxcIjpcIml0ZW0uYmVkLnNpbHZlci5uYW1lXCJ9LHtcInZhbHVlXCI6XCJiZWQ6N1wiLFwibGFiZWxcIjpcIml0ZW0uYmVkLmdyYXkubmFtZVwifSx7XCJ2YWx1ZVwiOlwiYmVkOjE1XCIsXCJsYWJlbFwiOlwiaXRlbS5iZWQuYmxhY2submFtZVwifSx7XCJ2YWx1ZVwiOlwiYmVkOjE0XCIsXCJsYWJlbFwiOlwiaXRlbS5iZWQucmVkLm5hbWVcIn0se1widmFsdWVcIjpcImJlZDo0XCIsXCJsYWJlbFwiOlwiaXRlbS5iZWQueWVsbG93Lm5hbWVcIn0se1widmFsdWVcIjpcImJlZDo1XCIsXCJsYWJlbFwiOlwiaXRlbS5iZWQubGltZS5uYW1lXCJ9LHtcInZhbHVlXCI6XCJiZWQ6MTNcIixcImxhYmVsXCI6XCJpdGVtLmJlZC5ncmVlbi5uYW1lXCJ9LHtcInZhbHVlXCI6XCJiZWQ6OVwiLFwibGFiZWxcIjpcIml0ZW0uYmVkLmN5YW4ubmFtZVwifSx7XCJ2YWx1ZVwiOlwiYmVkOjNcIixcImxhYmVsXCI6XCJpdGVtLmJlZC5saWdodEJsdWUubmFtZVwifSx7XCJ2YWx1ZVwiOlwiYmVkOjExXCIsXCJsYWJlbFwiOlwiaXRlbS5iZWQuYmx1ZS5uYW1lXCJ9LHtcInZhbHVlXCI6XCJiZWQ6MTBcIixcImxhYmVsXCI6XCJpdGVtLmJlZC5wdXJwbGUubmFtZVwifSx7XCJ2YWx1ZVwiOlwiYmVkOjJcIixcImxhYmVsXCI6XCJpdGVtLmJlZC5tYWdlbnRhLm5hbWVcIn0se1widmFsdWVcIjpcImJlZDo2XCIsXCJsYWJlbFwiOlwiaXRlbS5iZWQucGluay5uYW1lXCJ9LHtcInZhbHVlXCI6XCJ0YWxsX2dyYXNzXCIsXCJsYWJlbFwiOlwidGlsZS5kb3VibGVfcGxhbnQuZ3Jhc3MubmFtZVwifSx7XCJ2YWx1ZVwiOlwidHVydGxlX2VnZ1wiLFwibGFiZWxcIjpcInRpbGUudHVydGxlX2VnZy5uYW1lXCJ9LHtcInZhbHVlXCI6XCJzdW5mbG93ZXJcIixcImxhYmVsXCI6XCJ0aWxlLmRvdWJsZV9wbGFudC5zdW5mbG93ZXIubmFtZVwifSx7XCJ2YWx1ZVwiOlwibGlsYWNcIixcImxhYmVsXCI6XCJ0aWxlLmRvdWJsZV9wbGFudC5zeXJpbmdhLm5hbWVcIn0se1widmFsdWVcIjpcInBlb255XCIsXCJsYWJlbFwiOlwidGlsZS5kb3VibGVfcGxhbnQucGFlb25pYS5uYW1lXCJ9LHtcInZhbHVlXCI6XCJyb3NlX2J1c2hcIixcImxhYmVsXCI6XCJ0aWxlLmRvdWJsZV9wbGFudC5yb3NlLm5hbWVcIn0se1widmFsdWVcIjpcInRhbGxfZHJ5X2dyYXNzXCIsXCJsYWJlbFwiOlwidGlsZS50YWxsX2RyeV9ncmFzcy5uYW1lXCJ9LHtcInZhbHVlXCI6XCJsYXJnZV9mZXJuXCIsXCJsYWJlbFwiOlwidGlsZS5kb3VibGVfcGxhbnQuZmVybi5uYW1lXCJ9LHtcInZhbHVlXCI6XCJwaXRjaGVyX3BsYW50XCIsXCJsYWJlbFwiOlwidGlsZS5waXRjaGVyX3BsYW50Lm5hbWVcIn0se1widmFsdWVcIjpcImxlYWZfbGl0dGVyXCIsXCJsYWJlbFwiOlwidGlsZS5sZWFmX2xpdHRlci5uYW1lXCJ9LHtcInZhbHVlXCI6XCJwaW5rX3BldGFsc1wiLFwibGFiZWxcIjpcInRpbGUucGlua19wZXRhbHMubmFtZVwifSx7XCJ2YWx1ZVwiOlwid2lsZGZsb3dlcnNcIixcImxhYmVsXCI6XCJ0aWxlLndpbGRmbG93ZXJzLm5hbWVcIn0se1widmFsdWVcIjpcInNlYV9waWNrbGVcIixcImxhYmVsXCI6XCJ0aWxlLnNlYV9waWNrbGUubmFtZVwifSx7XCJ2YWx1ZVwiOlwidG9yY2hcIixcImxhYmVsXCI6XCJ0aWxlLnRvcmNoLm5hbWVcIn0se1widmFsdWVcIjpcInNvdWxfdG9yY2hcIixcImxhYmVsXCI6XCJ0aWxlLnNvdWxfdG9yY2gubmFtZVwifSx7XCJ2YWx1ZVwiOlwiY2FuZGxlXCIsXCJsYWJlbFwiOlwidGlsZS5jYW5kbGUubmFtZVwifSx7XCJ2YWx1ZVwiOlwiYmxhY2tfY2FuZGxlXCIsXCJsYWJlbFwiOlwidGlsZS5ibGFja19jYW5kbGUubmFtZVwifSx7XCJ2YWx1ZVwiOlwiYmx1ZV9jYW5kbGVcIixcImxhYmVsXCI6XCJ0aWxlLmJsdWVfY2FuZGxlLm5hbWVcIn0se1widmFsdWVcIjpcImJyb3duX2NhbmRsZVwiLFwibGFiZWxcIjpcInRpbGUuYnJvd25fY2FuZGxlLm5hbWVcIn0se1widmFsdWVcIjpcImN5YW5fY2FuZGxlXCIsXCJsYWJlbFwiOlwidGlsZS5jeWFuX2NhbmRsZS5uYW1lXCJ9LHtcInZhbHVlXCI6XCJncmF5X2NhbmRsZVwiLFwibGFiZWxcIjpcInRpbGUuZ3JheV9jYW5kbGUubmFtZVwifSx7XCJ2YWx1ZVwiOlwiZ3JlZW5fY2FuZGxlXCIsXCJsYWJlbFwiOlwidGlsZS5ncmVlbl9jYW5kbGUubmFtZVwifSx7XCJ2YWx1ZVwiOlwibGlnaHRfYmx1ZV9jYW5kbGVcIixcImxhYmVsXCI6XCJ0aWxlLmxpZ2h0X2JsdWVfY2FuZGxlLm5hbWVcIn0se1widmFsdWVcIjpcImxpZ2h0X2dyYXlfY2FuZGxlXCIsXCJsYWJlbFwiOlwidGlsZS5saWdodF9ncmF5X2NhbmRsZS5uYW1lXCJ9LHtcInZhbHVlXCI6XCJsaW1lX2NhbmRsZVwiLFwibGFiZWxcIjpcInRpbGUubGltZV9jYW5kbGUubmFtZVwifSx7XCJ2YWx1ZVwiOlwibWFnZW50YV9jYW5kbGVcIixcImxhYmVsXCI6XCJ0aWxlLm1hZ2VudGFfY2FuZGxlLm5hbWVcIn0se1widmFsdWVcIjpcIm9yYW5nZV9jYW5kbGVcIixcImxhYmVsXCI6XCJ0aWxlLm9yYW5nZV9jYW5kbGUubmFtZVwifSx7XCJ2YWx1ZVwiOlwicGlua19jYW5kbGVcIixcImxhYmVsXCI6XCJ0aWxlLnBpbmtfY2FuZGxlLm5hbWVcIn0se1widmFsdWVcIjpcInB1cnBsZV9jYW5kbGVcIixcImxhYmVsXCI6XCJ0aWxlLnB1cnBsZV9jYW5kbGUubmFtZVwifSx7XCJ2YWx1ZVwiOlwicmVkX2NhbmRsZVwiLFwibGFiZWxcIjpcInRpbGUucmVkX2NhbmRsZS5uYW1lXCJ9LHtcInZhbHVlXCI6XCJ3aGl0ZV9jYW5kbGVcIixcImxhYmVsXCI6XCJ0aWxlLndoaXRlX2NhbmRsZS5uYW1lXCJ9LHtcInZhbHVlXCI6XCJ5ZWxsb3dfY2FuZGxlXCIsXCJsYWJlbFwiOlwidGlsZS55ZWxsb3dfY2FuZGxlLm5hbWVcIn0se1widmFsdWVcIjpcInBvdGF0b1wiLFwibGFiZWxcIjpcIml0ZW0ucG90YXRvLm5hbWVcIn0se1widmFsdWVcIjpcImNhcnJvdFwiLFwibGFiZWxcIjpcIml0ZW0uY2Fycm90Lm5hbWVcIn0se1widmFsdWVcIjpcImJlZXRyb290X3NlZWRzXCIsXCJsYWJlbFwiOlwiaXRlbS5iZWV0cm9vdF9zZWVkcy5uYW1lXCJ9LHtcInZhbHVlXCI6XCJtZWxvbl9zZWVkc1wiLFwibGFiZWxcIjpcIml0ZW0ubWVsb25fc2VlZHMubmFtZVwifSx7XCJ2YWx1ZVwiOlwicHVtcGtpbl9zZWVkc1wiLFwibGFiZWxcIjpcIml0ZW0ucHVtcGtpbl9zZWVkcy5uYW1lXCJ9LHtcInZhbHVlXCI6XCJ0b3JjaGZsb3dlcl9zZWVkc1wiLFwibGFiZWxcIjpcIml0ZW0udG9yY2hmbG93ZXJfc2VlZHMubmFtZVwifSx7XCJ2YWx1ZVwiOlwid2hlYXRfc2VlZHNcIixcImxhYmVsXCI6XCJpdGVtLndoZWF0X3NlZWRzLm5hbWVcIn0se1widmFsdWVcIjpcImJvbmVfbWVhbFwiLFwibGFiZWxcIjpcIml0ZW0uZHllLndoaXRlLm5hbWVcIn0se1widmFsdWVcIjpcInN3ZWV0X2JlcnJpZXNcIixcImxhYmVsXCI6XCJpdGVtLnN3ZWV0X2JlcnJpZXMubmFtZVwifSx7XCJ2YWx1ZVwiOlwibmV0aGVyX3dhcnRcIixcImxhYmVsXCI6XCJpdGVtLm5ldGhlcl93YXJ0Lm5hbWVcIn1dfX0se1wiaWRcIjpcImU4NDY0OGUzLWZlNzUtZjljZS1iM2FmLWM3N2MyM2RlOWEyNVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlRvZ2dsZUdyb3VwXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcIjVhNmFkMDU0LWNjOTEtZDczNi00ZWFkLTYxMWQxZGJmYzhjZVwiLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcIjE1YThhMDA4LThhYjEtZDdmYi04NWM3LTllZTE1NjNmN2JjYVwiLFwidmFsdWVcIjowLFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5vcmllbnRhdGlvbi50aXRsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5wZW5jaWwub3JpZW50YXRpb24udG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZSxcIml0ZW1zXCI6W3tcImljb25cIjpcInBhY2s6Ly90ZXh0dXJlcy9lZGl0b3IvQ2FtZXJhLnBuZz9maWx0ZXJpbmc9cG9pbnRcIixcInZhbHVlXCI6MCxcInRvb2x0aXBcIjp7XCJ0aXRsZVwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5vcmllbnRhdGlvbi5jYW1lcmEudGl0bGVcIixcInByb3BzXCI6W1wiW34qaW5wdXR8JGlkPWVkaXRvcjpwZW5jaWw6dG9nZ2xlT3JpZW50YXRpb25Nb2RlfCRmb3JtYXQ9WyppbnB1dF1+XVwiXX0sXCJkZXNjcmlwdGlvblwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5vcmllbnRhdGlvbi5jYW1lcmEudG9vbHRpcFwiLFwicHJvcHNcIjpbXCJbfipuZXdMaW5lfl1bfipuZXdMaW5lfl1cIixcIlt+KmlucHV0fCRpZD1lZGl0b3I6cGVuY2lsOnRvZ2dsZU9yaWVudGF0aW9uTW9kZXxzaG93VW5zZXR8JGZvcm1hdD1bKmlucHV0XX5dXCJdfX19LHtcImljb25cIjpcInBhY2s6Ly90ZXh0dXJlcy9lZGl0b3IvV3JlbmNoLUFuZ2xlZC5wbmc/ZmlsdGVyaW5nPXBvaW50XCIsXCJ2YWx1ZVwiOjEsXCJ0b29sdGlwXCI6e1widGl0bGVcIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5wZW5jaWwub3JpZW50YXRpb24ubWFudWFsLnRpdGxlXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6cGVuY2lsOnRvZ2dsZU9yaWVudGF0aW9uTW9kZXwkZm9ybWF0PVsqaW5wdXRdfl1cIl19LFwiZGVzY3JpcHRpb25cIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5wZW5jaWwub3JpZW50YXRpb24ubWFudWFsLnRvb2x0aXBcIixcInByb3BzXCI6W1wiW34qbmV3TGluZX5dW34qbmV3TGluZX5dXCIsXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnBlbmNpbDp0b2dnbGVPcmllbnRhdGlvbk1vZGV8c2hvd1Vuc2V0fCRmb3JtYXQ9WyppbnB1dF1+XVwiXX19fV0sXCJoaWRkZW5FbnRyeUxhYmVsc1wiOnRydWV9fSx7XCJpZFwiOlwiODczNGQyYmItNTVhOS03NmViLWQzNDYtZjliMTQ5ZDU5YzFkXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6RHJvcGRvd25cIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiNWE2YWQwNTQtY2M5MS1kNzM2LTRlYWQtNjExZDFkYmZjOGNlXCIsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiZmE0YzIxMmMtZDMwMi1kMzE4LTI0ZWQtYTE5MGFmYTA1NDExXCIsXCJ2YWx1ZVwiOjEsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IucGVuY2lsLm9yaWVudGF0aW9uLmZyb250ZmFjZS50aXRsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5wZW5jaWwub3JpZW50YXRpb24uZnJvbnRmYWNlLnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJkcm9wZG93bkl0ZW1zXCI6W3tcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5vcmllbnRhdGlvbi5jYW1lcmEubm9ybWFsXCIsXCJ2YWx1ZVwiOjF9LHtcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5vcmllbnRhdGlvbi5jYW1lcmEub3Bwb3NpdGVcIixcInZhbHVlXCI6Mn0se1wibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IucGVuY2lsLm9yaWVudGF0aW9uLmNhbWVyYS5sZWZ0XCIsXCJ2YWx1ZVwiOjN9LHtcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5vcmllbnRhdGlvbi5jYW1lcmEucmlnaHRcIixcInZhbHVlXCI6NH0se1wibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IucGVuY2lsLm9yaWVudGF0aW9uLmNhbWVyYS5yYW5kb21cIixcInZhbHVlXCI6MTN9XSxcIm1heFZpc2libGVFbnRyaWVzXCI6NX19LHtcImlkXCI6XCJlZmY5MTcwNC1mNDYxLWRmYzEtOWZkYi05MmVkOTM4NzFmMTZcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCb29sZWFuXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcIjVhNmFkMDU0LWNjOTEtZDczNi00ZWFkLTYxMWQxZGJmYzhjZVwiLFwidmFsdWVcIjpmYWxzZSxcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCI5YzllMjk0Ni01YTNiLTFjZjUtMTAyYi0yNGE3YWE1ODVlNjBcIixcIm9wdGlvbnNcIjp7XCJ2YXJpYW50XCI6MCxcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5vcmllbnRhdGlvbi52ZXJ0aWNhbGZsaXAudGl0bGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3IucGVuY2lsLm9yaWVudGF0aW9uLnZlcnRpY2FsZmxpcC50b29sdGlwXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlfX0se1wiaWRcIjpcIjgyNWIxYWQ5LTJkMmYtNzhiOC00NGRlLWExYmNkNTkyMDAwNlwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkRpdmlkZXJcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiNWE2YWQwNTQtY2M5MS1kNzM2LTRlYWQtNjExZDFkYmZjOGNlXCJ9XSxcImluZm9Ub29sdGlwXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IucGVuY2lsLnRvb2wudGl0bGVcIixcImRlc2NyaXB0aW9uXCI6W3tcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC50b29sLnRvb2x0aXBcIixcInByb3BzXCI6W1wiW34qaW5wdXR8JGlkPWVkaXRvcjp0b29sTW9kZUtleUJpbmRpbmc6dG9nZ2xlUGVuY2lsQnJ1c2hNb2RlfCRmb3JtYXQ9WyppbnB1dF1+XVwiXX0se1wibGlua1wiOlwiaHR0cHM6Ly9ha2EubXMvQmVkcm9ja0VkaXRvclBlbmNpbFRvb2xcIixcInRleHRcIjpcInJlc291cmNlUGFjay5lZGl0b3IuaGVscC5sZWFybk1vcmVcIn1dfSxcImJvdW5kVG9vbElkXCI6XCJlZGl0b3I6bW9kYWxUb29sOnBlbmNpbFwiLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0WIntcImlkXCI6XCI5YWRkYWM5ZS0xNjU0LWQwM2QtZTI3YS0wNTA5ZWMzZTliOWZcIixcInBhbmVUeXBlXCI6MixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCI1YTZhZDA1NC1jYzkxLWQ3MzYtNGVhZC02MTFkMWRiZmM4Y2VcIixcImNvbGxhcHNlZFwiOmZhbHNlLFwibGF5b3V0XCI6MixcImhhc0V4cGFuZGVyXCI6ZmFsc2UsXCJpdGVtc1wiOlt7XCJpZFwiOlwiZGRmOWE4NGItMzQ3OC0zZDdhLThlYjYtMjM1NWU1MDhiYTFhXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VG9nZ2xlR3JvdXBcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiOWFkZGFjOWUtMTY1NC1kMDNkLWUyN2EtMDUwOWVjM2U5YjlmXCIsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiYmU0NTBlMTEtM2YzNS02ZjJhLWY3YjMtYTdjNWYwZTk4NzBjXCIsXCJ2YWx1ZVwiOjAsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IucGVuY2lsLmRyYXd0eXBlLnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5kcmF3dHlwZS50b29sdGlwXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlLFwiaXRlbXNcIjpbe1widmFsdWVcIjowLFwiaWNvblwiOlwiYmxvY2tzSWNvblwiLFwidG9vbHRpcFwiOntcInRpdGxlXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3IucGVuY2lsLmRyYXd0eXBlLmJsb2Nrcy50aXRsZVwiLFwicHJvcHNcIjpbXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnBlbmNpbDp0b2dnbGVEcmF3TW9kZXwkZm9ybWF0PVsqaW5wdXRdfl1cIl19LFwiZGVzY3JpcHRpb25cIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5wZW5jaWwuZHJhd3R5cGUuYmxvY2tzLnRvb2x0aXBcIixcInByb3BzXCI6W1wiW34qbmV3TGluZX5dW34qbmV3TGluZX5dXCIsXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnBlbmNpbDp0b2dnbGVEcmF3TW9kZXwkZm9ybWF0PVsqaW5wdXRdfl1cIl19fX0se1widmFsdWVcIjoxLFwiaWNvblwiOlwicGFjazovL3RleHR1cmVzL2VkaXRvci9PYmplY3RUb29sLnBuZz9maWx0ZXJpbmc9cG9pbnRcIixcInRvb2x0aXBcIjp7XCJ0aXRsZVwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5kcmF3dHlwZS5vYmplY3RzLnRpdGxlXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6cGVuY2lsOnRvZ2dsZURyYXdNb2RlfCRmb3JtYXQ9WyppbnB1dF1+XVwiXX0sXCJkZXNjcmlwdGlvblwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5kcmF3dHlwZS5vYmplY3RzLnRvb2x0aXBcIixcInByb3BzXCI6W1wiW34qbmV3TGluZX5dW34qbmV3TGluZX5dXCIsXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnBlbmNpbDp0b2dnbGVEcmF3TW9kZXwkZm9ybWF0PVsqaW5wdXRdfl1cIl19fX1dLFwiaGlkZGVuRW50cnlMYWJlbHNcIjp0cnVlfX0se1wiaWRcIjpcImE3OGU2Y2U4LTM0YmQtNzZmZS1kZTkzLWUwZWZmMzcyNTY0NVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlRvZ2dsZUdyb3VwXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcIjlhZGRhYzllLTE2NTQtZDAzZC1lMjdhLTA1MDllYzNlOWI5ZlwiLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcImRkYWM5Yjk3LWQ0N2YtZjE0MS0yNjQxLTg5MWNmM2I4MTFmY1wiLFwidmFsdWVcIjowLFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5lZGl0bW9kZS50aXRsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5wZW5jaWwuZWRpdG1vZGUudG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZSxcIml0ZW1zXCI6W3tcInZhbHVlXCI6MCxcImljb25cIjpcInBhY2s6Ly90ZXh0dXJlcy9lZGl0b3IvUGVuY2lsLnBuZz9maWx0ZXJpbmc9cG9pbnRcIixcInRvb2x0aXBcIjp7XCJ0aXRsZVwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5lZGl0bW9kZS5kcmF3LnRpdGxlXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6cGVuY2lsOnRvZ2dsZUVkaXRNb2RlfCRmb3JtYXQ9WyppbnB1dF1+XVwiXX0sXCJkZXNjcmlwdGlvblwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5lZGl0bW9kZS5kcmF3LnRvb2x0aXBcIixcInByb3BzXCI6W1wiW34qbmV3TGluZX5dW34qbmV3TGluZX5dXCIsXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnBlbmNpbDp0b2dnbGVFZGl0TW9kZXxzaG93VW5zZXR8JGZvcm1hdD1bKmlucHV0XX5dXCJdfX19LHtcInZhbHVlXCI6MSxcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBlbmNpbC5lZGl0bW9kZS5lcmFzZS50aXRsZVwiLFwiaWNvblwiOlwicGFjazovL3RleHR1cmVzL2VkaXRvci9FcmFzZS5wbmc/ZmlsdGVyaW5nPXBvaW50XCIsXCJ0b29sdGlwXCI6e1widGl0bGVcIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5wZW5jaWwuZWRpdG1vZGUuZXJhc2UudGl0bGVcIixcInByb3BzXCI6W1wiW34qaW5wdXR8JGlkPWVkaXRvcjpwZW5jaWw6dG9nZ2xlRWRpdE1vZGV8JGZvcm1hdD1bKmlucHV0XX5dXCJdfSxcImRlc2NyaXB0aW9uXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3IucGVuY2lsLmVkaXRtb2RlLmVyYXNlLnRvb2x0aXBcIixcInByb3BzXCI6W1wiW34qbmV3TGluZX5dW34qbmV3TGluZX5dXCIsXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnBlbmNpbDp0b2dnbGVFZGl0TW9kZXxzaG93VW5zZXR8JGZvcm1hdD1bKmlucHV0XX5dXCJdfX19XSxcImhpZGRlbkVudHJ5TGFiZWxzXCI6dHJ1ZX19XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0NIntcImlkXCI6XCI3OWIxNDYxZi0yZjk3LTE3YTUtMDgwNi1iODAwNDI2ZTU5YjlcIixcInBhbmVUeXBlXCI6MSxcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBhc3RlcHJldmlldy50b29sLnRpdGxlXCIsXCJ2aXNpYmxlXCI6ZmFsc2UsXCJpdGVtc1wiOlt7XCJpZFwiOlwiYzA1YjQ3MTUtMjJhZi01MTZkLTQwOTctOWRiNTY4ZjRiNGRmXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VG9nZ2xlR3JvdXBcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiNzliMTQ2MWYtMmY5Ny0xN2E1LTA4MDYtYjgwMDQyNmU1OWI5XCIsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiM2ZlZmM3MzktNDdiNS01NTZhLTg5YWItMTNjYjE1NDYwMzUxXCIsXCJ2YWx1ZVwiOjAsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IucGFzdGVwcmV2aWV3Lm1vZGUudGl0bGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3IucGFzdGVwcmV2aWV3Lm1vZGUudG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZSxcIml0ZW1zXCI6W3tcInZhbHVlXCI6MCxcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBhc3RlcHJldmlldy5tb2RlLnBhc3RlLnRpdGxlXCIsXCJpY29uXCI6XCJwYWNrOi8vdGV4dHVyZXMvZWRpdG9yL1Bhc3RlLnBuZz9maWx0ZXJpbmc9cG9pbnRcIixcInRvb2x0aXBcIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5wYXN0ZXByZXZpZXcubW9kZS5wYXN0ZS50b29sdGlwXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6cGFzdGVQcmV2aWV3VG9vbEtleUJpbmRpbmc6cGFzdGVBdEN1cnNvci5FbnRlcnwkZm9ybWF0PVsqaW5wdXRdfl1cIl19fSx7XCJ2YWx1ZVwiOjEsXCJsYWJlbFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5wYXN0ZXByZXZpZXcubW9kZS5tb3ZlLnRpdGxlXCIsXCJpY29uXCI6XCJkcmFnSWNvblwiLFwidG9vbHRpcFwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnBhc3RlcHJldmlldy5tb2RlLm1vdmUudG9vbHRpcFwiLFwicHJvcHNcIjpbXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnBhc3RlUHJldmlld1Rvb2xLZXlCaW5kaW5nOnBhc3RlQXRDdXJzb3IuRW50ZXJ8JGZvcm1hdD1bKmlucHV0XX5dXCJdfX1dLFwiaGlkZGVuRW50cnlMYWJlbHNcIjp0cnVlfX1dLFwiaW5mb1Rvb2x0aXBcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5wYXN0ZXByZXZpZXcudG9vbC50aXRsZVwiLFwiZGVzY3JpcHRpb25cIjpbe1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3IucGFzdGVwcmV2aWV3LnRvb2wudGlwXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnBhc3RlcHJldmlld3wkZm9ybWF0PVsqaW5wdXRdfl1cIixcIlt+KmlucHV0fCRpZD1lZGl0b3I6cGFzdGVQcmV2aWV3VG9vbEtleUJpbmRpbmc6dG9nZ2xlTW9kZXwkZm9ybWF0PVsqaW5wdXRdfl1cIl19LHtcImxpbmtcIjpcImh0dHBzOi8vYWthLm1zL0JlZHJvY2tFZGl0b3JQYXN0ZVByZXZpZXdcIixcInRleHRcIjpcInJlc291cmNlUGFjay5lZGl0b3IuaGVscC5sZWFybk1vcmVcIn1dfSxcImJvdW5kVG9vbElkXCI6XCJlZGl0b3I6bW9kYWxUb29sOnBhc3RlUHJldmlld1wiLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0gIntcImlkXCI6XCI4NzA0OWU0MC1mYmUxLWE4MTctMTU3Ni04Nzc2NjgzMmM4Y2RcIixcInBhbmVUeXBlXCI6MSxcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUudGl0bGVcIixcInZpc2libGVcIjpmYWxzZSxcIml0ZW1zXCI6W3tcImlkXCI6XCJhNWRjNzhhYi0yODYzLWEzZDctYmJkMS04Y2M0ZDg5YTZmZjVcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpEcm9wZG93blwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCI4NzA0OWU0MC1mYmUxLWE4MTctMTU3Ni04Nzc2NjgzMmM4Y2RcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCJiODk5YzdkOC0yY2RkLWJhNTMtMjJhZS0xNmU5YjRkZTAyZTVcIixcInZhbHVlXCI6MCxcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBhbmUuYWxnb3JpdGhtLnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS5hbGdvcml0aG0udG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZSxcImRyb3Bkb3duSXRlbXNcIjpbe1wibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5wYW5lLmFsZ29yaXRobS5EaXJlY3RcIixcInZhbHVlXCI6MH0se1wibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5wYW5lLmFsZ29yaXRobS5TdGFnZ2VyZWRDb250b3VyXCIsXCJ2YWx1ZVwiOjF9XSxcIm1heFZpc2libGVFbnRyaWVzXCI6NX19LHtcImlkXCI6XCIxY2ZmYmM4YS1iZmI3LWY1YzktNDkxYy04NzgyZjQxNGIzZTVcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpEaXZpZGVyXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcIjg3MDQ5ZTQwLWZiZTEtYTgxNy0xNTc2LTg3NzY2ODMyYzhjZFwifSx7XCJpZFwiOlwiNjRlMzc5Y2UtNWFkNi0wOTI1LTdkOWQtYmU4YzVhZTNkYWVmXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VG9nZ2xlR3JvdXBcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiODcwNDllNDAtZmJlMS1hODE3LTE1NzYtODc3NjY4MzJjOGNkXCIsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiNTVlZWY4MjgtOWNhYy03MWJkLWM0NDItMDYyNjQwZTg5YWZkXCIsXCJ2YWx1ZVwiOi0xLFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucXVpY2tBY3Rpb24udGl0bGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5xdWlja0FjdGlvbi50b29sdGlwXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlLFwiaXRlbXNcIjpbe1widmFsdWVcIjoxLFwiaWNvblwiOlwiZmlsbEljb25cIixcInRvb2x0aXBcIjp7XCJ0aXRsZVwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucXVpY2tBY3Rpb24uZmlsbExpbmVzXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6bGluZVRvb2xLZXlCaW5kaW5nOmZpbGx8JGZvcm1hdD1bKmlucHV0XX5dXCJdfSxcImRlc2NyaXB0aW9uXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucXVpY2tBY3Rpb24uZmlsbExpbmVzLnRvb2x0aXBcIn19LHtcInZhbHVlXCI6MixcImljb25cIjpcInRyYXNoQ2FuSWNvblwiLFwidG9vbHRpcFwiOntcInRpdGxlXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5xdWlja0FjdGlvbi5kZWxldGVCbG9ja3NcIixcInByb3BzXCI6W1wiW34qaW5wdXR8JGlkPWVkaXRvcjpsaW5lVG9vbEtleUJpbmRpbmc6ZGVsZXRlfCRmb3JtYXQ9WyppbnB1dF1+XVwiXX0sXCJkZXNjcmlwdGlvblwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnF1aWNrQWN0aW9uLmRlbGV0ZUJsb2Nrcy50b29sdGlwXCJ9fSx7XCJ2YWx1ZVwiOjMsXCJpY29uXCI6XCJtYXJxdWVlQWRkSWNvblwiLFwidG9vbHRpcFwiOntcInRpdGxlXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5xdWlja0FjdGlvbi5hZGRUb1NlbGVjdGlvblwiLFwicHJvcHNcIjpbXCJbfippbnB1dHwkaWQ9ZWRpdG9yOmxpbmVUb29sS2V5QmluZGluZzphZGRUb1NlbGVjdGlvbnwkZm9ybWF0PVsqaW5wdXRdfl1cIl19LFwiZGVzY3JpcHRpb25cIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5xdWlja0FjdGlvbi5hZGRUb1NlbGVjdGlvbi50b29sdGlwXCJ9fSx7XCJ2YWx1ZVwiOjQsXCJpY29uXCI6XCJwYWNrOi8vdGV4dHVyZXMvZWRpdG9yL1BvaW50LVN1YnRyYWN0LnBuZ1wiLFwidG9vbHRpcFwiOntcInRpdGxlXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5xdWlja0FjdGlvbi5jbGVhclNlbGVjdGVkUG9pbnRzXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6bGluZVRvb2xLZXlCaW5kaW5nOmNsZWFyU2VsZWN0ZWR8JGZvcm1hdD1bKmlucHV0XX5dXCJdfSxcImRlc2NyaXB0aW9uXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucXVpY2tBY3Rpb24uY2xlYXJTZWxlY3RlZFBvaW50cy50b29sdGlwXCJ9fSx7XCJ2YWx1ZVwiOjUsXCJpY29uXCI6XCJjbGVhckljb25cIixcInRvb2x0aXBcIjp7XCJ0aXRsZVwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucXVpY2tBY3Rpb24uY2xlYXJBbGxQb2ludHNcIixcInByb3BzXCI6W1wiW34qaW5wdXR8JGlkPWVkaXRvcjpsaW5lVG9vbEtleUJpbmRpbmc6Y2xlYXJBbGx8JGZvcm1hdD1bKmlucHV0XX5dXCJdfSxcImRlc2NyaXB0aW9uXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucXVpY2tBY3Rpb24uY2xlYXJBbGxQb2ludHMudG9vbHRpcFwifX1dLFwiaGlkZGVuRW50cnlMYWJlbHNcIjp0cnVlfX0se1wiaWRcIjpcIjMxODE4OTEwLWY0MGYtZWRjYy0zM2JkLTA5NzkwMGE5MzE0MVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkRpdmlkZXJcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiODcwNDllNDAtZmJlMS1hODE3LTE1NzYtODc3NjY4MzJjOGNkXCJ9LHtcImlkXCI6XCI0OWI0MGE1Ni1mYzYyLTM0OTctOWRkOS0zNTllMjJhZmFjNGZcIixcInBhbmVJZFwiOlwiODcwNDllNDAtZmJlMS1hODE3LTE1NzYtODc3NjY4MzJjOGNkXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6U3ViUGFuZVwifSx7XCJpZFwiOlwiYzg3Y2QwOWYtNTIxYy01NGVlLTY4M2YtNzJjYTczZmVkN2Y5XCIsXCJwYW5lSWRcIjpcIjg3MDQ5ZTQwLWZiZTEtYTgxNy0xNTc2LTg3NzY2ODMyYzhjZFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlN1YlBhbmVcIn0se1wiaWRcIjpcImM2OGVjZjNhLTk4YWUtYzUxNy0zNzE4LWI5OWI1NDQxMjU2NVwiLFwicGFuZUlkXCI6XCI4NzA0OWU0MC1mYmUxLWE4MTctMTU3Ni04Nzc2NjgzMmM4Y2RcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6ZmFsc2UsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6U3ViUGFuZVwifSx7XCJpZFwiOlwiODc1ZDhlYmItOWI5Ny1hMzEyLTQ4YTUtZWZhNmQ4MjE4NGQ1XCIsXCJwYW5lSWRcIjpcIjg3MDQ5ZTQwLWZiZTEtYTgxNy0xNTc2LTg3NzY2ODMyYzhjZFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlN1YlBhbmVcIn1dLFwiaW5mb1Rvb2x0aXBcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnRpdGxlXCIsXCJkZXNjcmlwdGlvblwiOltcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS50b29sdGlwXCIse1wibGlua1wiOlwiaHR0cHM6Ly9ha2EubXMvQmVkcm9ja0VkaXRvckxpbmVUb29sXCIsXCJ0ZXh0XCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmhlbHAubGVhcm5Nb3JlXCJ9XX0sXCJib3VuZFRvb2xJZFwiOlwiZWRpdG9yOm1vZGFsVG9vbDpsaW5lXCIsXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0MIntcImlkXCI6XCI0YmRmMWYxOS05MTMwLTY5NjUtY2M5OS00Mjk2Y2ZhYmJhYjFcIixcInBhbmVUeXBlXCI6MixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJlZGl0b3I6bW9kYWxUb29sOmxpbmU6aGlnaFByaW9yaXR5RmlsbENvbmZpcm1hdGlvblwiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJoYXNNYXJnaW5zXCI6ZmFsc2UsXCJoYXNFeHBhbmRlclwiOmZhbHNlLFwiaXRlbXNcIjpbe1wiaWRcIjpcImU2YmQ2YzczLTM2MTYtNTNhYy0zMjM4LWZkNGExYjg5ZTc5MFwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlRleHRcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiNGJkZjFmMTktOTEzMC02OTY1LWNjOTktNDI5NmNmYWJiYWIxXCIsXCJ2YWx1ZVwiOlwiXCIsXCJvcHRpb25zXCI6e1wiYm9yZGVyXCI6dHJ1ZSxcImFsaWdubWVudFwiOjF9fSx7XCJpZFwiOlwiMDNmNTI1Y2MtMjIyYi0wYzg1LWIzMzAtODM5MjMyZWE5YTQ4XCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VGV4dFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCI0YmRmMWYxOS05MTMwLTY5NjUtY2M5OS00Mjk2Y2ZhYmJhYjFcIixcInZhbHVlXCI6XCJcIixcIm9wdGlvbnNcIjp7XCJib3JkZXJcIjpmYWxzZSxcImFsaWdubWVudFwiOjF9fSx7XCJpZFwiOlwiNGYxYTBjOTktNTc0NS03YWVmLTZmZTYtODc2YzRjZjM5NTNlXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6RGl2aWRlclwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCI0YmRmMWYxOS05MTMwLTY5NjUtY2M5OS00Mjk2Y2ZhYmJhYjFcIn0se1wiaWRcIjpcIjBmYjAyNDQ2LTM1OGUtYTlhYy1jNDUyLTAzOGU3YTQ5Nzk5OVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJ1dHRvblwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCI0YmRmMWYxOS05MTMwLTY5NjUtY2M5OS00Mjk2Y2ZhYmJhYjFcIixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwiZWRpdG9yLnNoYXJlZFV0aWxzLmhpZ2hQcmlvcml0eUZpbGxHdWFyZC55ZXNcIixcInZhcmlhbnRcIjozfX0se1wiaWRcIjpcImQxNTY5ZTE4LTA0NjctNjUzMS0xZjZkLWJhMDVhYTdjMGMyYVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJ1dHRvblwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCI0YmRmMWYxOS05MTMwLTY5NjUtY2M5OS00Mjk2Y2ZhYmJhYjFcIixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwiZWRpdG9yLnNoYXJlZFV0aWxzLmhpZ2hQcmlvcml0eUZpbGxHdWFyZC55ZXNBbmREb250UmVtaW5kXCIsXCJ2YXJpYW50XCI6M319LHtcImlkXCI6XCIxNTBmMDVhNy03MmU2LTk2NjUtMjgzMy00NzM0OWE4NmMyODNcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCdXR0b25cIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiNGJkZjFmMTktOTEzMC02OTY1LWNjOTktNDI5NmNmYWJiYWIxXCIsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcImVkaXRvci5zaGFyZWRVdGlscy5oaWdoUHJpb3JpdHlGaWxsR3VhcmQubm9cIn19XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0BIntcImlkXCI6XCJlZGl0b3I6bW9kYWxUb29sOmxpbmU6aGlnaFByaW9yaXR5RmlsbENvbmZpcm1hdGlvblwiLFwicGFuZVR5cGVcIjo1LFwidGl0bGVcIjpcImVkaXRvci5zaGFyZWRVdGlscy5oaWdoUHJpb3JpdHlGaWxsR3VhcmQudGl0bGVcIixcInZpc2libGVcIjp0cnVlLFwiY2FuVXNlckRpc21pc3NcIjp0cnVlLFwiY29udGVudFBhbmVJZFwiOlwiNGJkZjFmMTktOTEzMC02OTY1LWNjOTktNDI5NmNmYWJiYWIxXCIsXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0CIntcImlkXCI6XCI0OWI0MGE1Ni1mYzYyLTM0OTctOWRkOS0zNTllMjJhZmFjNGZcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJIaWRkZW4gQ3Vyc29yIENvbnRyb2wgSG9sZGVyIFBhbmVcIixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCI4NzA0OWU0MC1mYmUxLWE4MTctMTU3Ni04Nzc2NjgzMmM4Y2RcIixcImNvbGxhcHNlZFwiOmZhbHNlLFwiaGFzRXhwYW5kZXJcIjpmYWxzZSxcIml0ZW1zXCI6W10sXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0SIntcImlkXCI6XCJjODdjZDA5Zi01MjFjLTU0ZWUtNjgzZi03MmNhNzNmZWQ3ZjlcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS5nbG9iYWxsaW5ld2VpZ2h0LnRpdGxlXCIsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhcmVudFBhbmVJZFwiOlwiODcwNDllNDAtZmJlMS1hODE3LTE1NzYtODc3NjY4MzJjOGNkXCIsXCJjb2xsYXBzZWRcIjpmYWxzZSxcImhhc0V4cGFuZGVyXCI6dHJ1ZSxcImluZm9Ub29sdGlwXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5wYW5lLmdsb2JhbGxpbmV3ZWlnaHQudGl0bGVcIixcImRlc2NyaXB0aW9uXCI6W1wicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBhbmUudGhpY2tuZXNzV2VpZ2h0LnRvb2x0aXBcIl19LFwiaXRlbXNcIjpbe1wiaWRcIjpcIjAxOWU3MDQ3LTM1YmEtNjE2OS1jYTdjLWRmYzZkOTgzYjNkZFwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJvb2xlYW5cIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiYzg3Y2QwOWYtNTIxYy01NGVlLTY4M2YtNzJjYTczZmVkN2Y5XCIsXCJ2YWx1ZVwiOmZhbHNlLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcImM0YWU2NDc3LTliZjktYTljNS03ZWNjLThlMmUxMjM4ZWRkNlwiLFwib3B0aW9uc1wiOntcInZhcmlhbnRcIjowLFwidGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5wYW5lLnVuaWZvcm1XZWlnaHQudGl0bGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5wYW5lLnVuaWZvcm1XZWlnaHQudG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZX19LHtcImlkXCI6XCJhY2ZiMTkxMy0yMDgzLTlkZTctYzcxYi1jZGU1ZmZlNjI3MmRcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpOdW1iZXJcIixcImVuYWJsZVwiOmZhbHNlLFwidmlzaWJsZVwiOmZhbHNlLFwicGFuZUlkXCI6XCJjODdjZDA5Zi01MjFjLTU0ZWUtNjgzZi03MmNhNzNmZWQ3ZjlcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCJlODQzMTFmYS02ZGQ1LTY5YmItMDRiZS1hNzMwNTE0ZDZkMDZcIixcInZhbHVlXCI6MSxcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBhbmUudGhpY2tuZXNzV2VpZ2h0LnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS50aGlja25lc3NXZWlnaHQudG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZSxcInZhcmlhbnRcIjoxLFwibWluXCI6MSxcIm1heFwiOjUsXCJpc0ludGVnZXJcIjp0cnVlfX0se1wiaWRcIjpcIjkzOTJjN2JmLTA2NWUtNDc4Ny03MjlmLWI3ZWI1MmI4YTcyY1wiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOk51bWJlclwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJjODdjZDA5Zi01MjFjLTU0ZWUtNjgzZi03MmNhNzNmZWQ3ZjlcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCI1MjEwZTQ2NS0xNGU3LTNhNjItOWU5ZC1kN2RhNjIwODIzZDJcIixcInZhbHVlXCI6MSxcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBhbmUudGhpY2tuZXNzSG9yaXpvbnRhbFdlaWdodC50aXRsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBhbmUudGhpY2tuZXNzSG9yaXpvbnRhbFdlaWdodC50b29sdGlwXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlLFwidmFyaWFudFwiOjEsXCJtaW5cIjoxLFwibWF4XCI6NSxcImlzSW50ZWdlclwiOnRydWV9fSx7XCJpZFwiOlwiMDJmNjc3MzAtMmIxMi1iZGMzLTMzOWMtMTVkMjg5MTQwZGVjXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6TnVtYmVyXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImM4N2NkMDlmLTUyMWMtNTRlZS02ODNmLTcyY2E3M2ZlZDdmOVwiLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcIjY2YjE0ODE4LTA4ZGEtNGI0My00Y2EwLTI1MmVkMjQzYWNiY1wiLFwidmFsdWVcIjoxLFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS50aGlja25lc3NWZXJ0aWNhbFdlaWdodC50aXRsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBhbmUudGhpY2tuZXNzVmVydGljYWxXZWlnaHQudG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZSxcInZhcmlhbnRcIjoxLFwibWluXCI6MSxcIm1heFwiOjUsXCJpc0ludGVnZXJcIjp0cnVlfX1dLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0EIntcImlkXCI6XCJjNjhlY2YzYS05OGFlLWM1MTctMzcxOC1iOTliNTQ0MTI1NjVcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJQb2ludCBQYW5lXCIsXCJ2aXNpYmxlXCI6ZmFsc2UsXCJwYXJlbnRQYW5lSWRcIjpcIjg3MDQ5ZTQwLWZiZTEtYTgxNy0xNTc2LTg3NzY2ODMyYzhjZFwiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJoYXNFeHBhbmRlclwiOmZhbHNlLFwiaXRlbXNcIjpbe1wiaWRcIjpcIjY4NmU2ZDI4LWNiMDctYzljNC0zMGQyLTg0ODZlMzFjMjRiMVwiLFwicGFuZUlkXCI6XCJjNjhlY2YzYS05OGFlLWM1MTctMzcxOC1iOTliNTQ0MTI1NjVcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdWJQYW5lXCJ9LHtcImlkXCI6XCI1ZGY2NmUzNi1kMzM0LTcyYWUtYWY2Zi02Mzg1MDllMGRlOTlcIixcInBhbmVJZFwiOlwiYzY4ZWNmM2EtOThhZS1jNTE3LTM3MTgtYjk5YjU0NDEyNTY1XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6U3ViUGFuZVwifV0sXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0HIntcImlkXCI6XCI2ODZlNmQyOC1jYjA3LWM5YzQtMzBkMi04NDg2ZTMxYzI0YjFcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucG9pbnQucHJvcGVydGllcy5wYW5lLnRpdGxlXCIsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhcmVudFBhbmVJZFwiOlwiYzY4ZWNmM2EtOThhZS1jNTE3LTM3MTgtYjk5YjU0NDEyNTY1XCIsXCJjb2xsYXBzZWRcIjpmYWxzZSxcImhhc01hcmdpbnNcIjpmYWxzZSxcImhhc0V4cGFuZGVyXCI6dHJ1ZSxcImluZm9Ub29sdGlwXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5wb2ludC5wcm9wZXJ0aWVzLnBhbmUudGl0bGVcIixcImRlc2NyaXB0aW9uXCI6W1wicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBvaW50LnByb3BlcnRpZXMucGFuZS50b29sdGlwXCJdfSxcIml0ZW1zXCI6W3tcImlkXCI6XCI5NzA0MTA0NS1lNjk4LTlmOTYtZjM4Yy1jYzUwYTc3YzYyOGJcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpWZWN0b3IzXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcIjY4NmU2ZDI4LWNiMDctYzljNC0zMGQyLTg0ODZlMzFjMjRiMVwiLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcImYzYWY3Y2NkLTU1NzEtMzZmMy0xNjk4LWU0NDNmYjE5YWFhM1wiLFwidmFsdWVcIjp7XCJ4XCI6MCxcInlcIjowLFwielwiOjB9LFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucG9pbnQucHJvcGVydGllcy5wb3NpdGlvbi5wYW5lLnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucG9pbnQucHJvcGVydGllcy5wb3NpdGlvbi5wYW5lLnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJpc0ludGVnZXJcIjpmYWxzZX19XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0WIntcImlkXCI6XCI1ZGY2NmUzNi1kMzM0LTcyYWUtYWY2Zi02Mzg1MDllMGRlOTlcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucG9pbnQud2VpZ2h0LnBhbmUudGl0bGVcIixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJjNjhlY2YzYS05OGFlLWM1MTctMzcxOC1iOTliNTQ0MTI1NjVcIixcImNvbGxhcHNlZFwiOmZhbHNlLFwiaGFzTWFyZ2luc1wiOmZhbHNlLFwiaGFzRXhwYW5kZXJcIjp0cnVlLFwiaW5mb1Rvb2x0aXBcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBvaW50LndlaWdodC5wYW5lLnRpdGxlXCIsXCJkZXNjcmlwdGlvblwiOltcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5wb2ludC53ZWlnaHQucGFuZS50b29sdGlwXCJdfSxcIml0ZW1zXCI6W3tcImlkXCI6XCI3NzIyYWQ2Ny00N2IyLTk0MDItOWYwMC0yNWZhMDU2NjBmNmJcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCb29sZWFuXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcIjVkZjY2ZTM2LWQzMzQtNzJhZS1hZjZmLTYzODUwOWUwZGU5OVwiLFwidmFsdWVcIjp0cnVlLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcImMyMDRjY2EyLWY2M2QtMWJmMi0yNTRkLTM5YzFiMjkyZDNiMlwiLFwib3B0aW9uc1wiOntcInZhcmlhbnRcIjowLFwidGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5wb2ludC5nbG9iYWx3ZWlnaHQudGl0bGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5wb2ludC5nbG9iYWx3ZWlnaHQudG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZX19LHtcImlkXCI6XCJlMTc3MThmNy1mNTAzLTkzODUtODQ5ZC05YWY3OTI5ZjFmYjVcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCb29sZWFuXCIsXCJlbmFibGVcIjpmYWxzZSxcInZpc2libGVcIjpmYWxzZSxcInBhbmVJZFwiOlwiNWRmNjZlMzYtZDMzNC03MmFlLWFmNmYtNjM4NTA5ZTBkZTk5XCIsXCJ2YWx1ZVwiOmZhbHNlLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcIjk2Mjg1NDE4LTM2ZDUtZjlmNy1kMzY0LTViYWY2YTY0MzUwYVwiLFwib3B0aW9uc1wiOntcInZhcmlhbnRcIjowLFwidGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5wYW5lLnVuaWZvcm1XZWlnaHQudGl0bGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5wYW5lLnBvaW50LnVuaWZvcm1XZWlnaHQudG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZX19LHtcImlkXCI6XCIzN2JjNzNhNC00NTJjLTA2Y2QtMzQ2NC04ZjBhNmVjMGQwZTNcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpOdW1iZXJcIixcImVuYWJsZVwiOmZhbHNlLFwidmlzaWJsZVwiOmZhbHNlLFwicGFuZUlkXCI6XCI1ZGY2NmUzNi1kMzM0LTcyYWUtYWY2Zi02Mzg1MDllMGRlOTlcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCIwMGEwYjhhZC00ZTI2LWFiNmItNGYzMy0xMzU4ZGVjNTNiMTZcIixcInZhbHVlXCI6MSxcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBhbmUudGhpY2tuZXNzV2VpZ2h0LnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS5wb2ludC50aGlja25lc3NXZWlnaHQudG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZSxcInZhcmlhbnRcIjoxLFwibWluXCI6MSxcIm1heFwiOjUsXCJpc0ludGVnZXJcIjp0cnVlfX0se1wiaWRcIjpcIjgzYmMwNGEzLWNhYjktMWJkMi1mYWUwLWRlNGIyNDRiMjdmOVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOk51bWJlclwiLFwiZW5hYmxlXCI6ZmFsc2UsXCJ2aXNpYmxlXCI6ZmFsc2UsXCJwYW5lSWRcIjpcIjVkZjY2ZTM2LWQzMzQtNzJhZS1hZjZmLTYzODUwOWUwZGU5OVwiLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcImEwYzZjZDJhLTI5ZGYtZDc1ZC04YWJmLTNiMzM4MDVjOWM1YlwiLFwidmFsdWVcIjoxLFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS50aGlja25lc3NIb3Jpem9udGFsV2VpZ2h0LnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS5wb2ludC50aGlja25lc3NIb3Jpem9udGFsV2VpZ2h0LnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJ2YXJpYW50XCI6MSxcIm1pblwiOjEsXCJtYXhcIjo1LFwiaXNJbnRlZ2VyXCI6dHJ1ZX19LHtcImlkXCI6XCI5MTJmZTVhNS1mN2YxLTgxMzUtOTZjMy1jMDQ1YzljMjQxZTFcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpOdW1iZXJcIixcImVuYWJsZVwiOmZhbHNlLFwidmlzaWJsZVwiOmZhbHNlLFwicGFuZUlkXCI6XCI1ZGY2NmUzNi1kMzM0LTcyYWUtYWY2Zi02Mzg1MDllMGRlOTlcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCI0ZDAyZGNhYS1kOWVkLWYyOWYtNDEwNS1iMzM5NzcyMzJmMzdcIixcInZhbHVlXCI6MSxcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBhbmUudGhpY2tuZXNzVmVydGljYWxXZWlnaHQudGl0bGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5wYW5lLnBvaW50LnRoaWNrbmVzc1ZlcnRpY2FsV2VpZ2h0LnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJ2YXJpYW50XCI6MSxcIm1pblwiOjEsXCJtYXhcIjo1LFwiaXNJbnRlZ2VyXCI6dHJ1ZX19XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0FIntcImlkXCI6XCI4NzVkOGViYi05Yjk3LWEzMTItNDhhNS1lZmE2ZDgyMTg0ZDVcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJTZWdtZW50IE9wdGlvbnNcIixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCI4NzA0OWU0MC1mYmUxLWE4MTctMTU3Ni04Nzc2NjgzMmM4Y2RcIixcImNvbGxhcHNlZFwiOmZhbHNlLFwiaGFzRXhwYW5kZXJcIjpmYWxzZSxcIml0ZW1zXCI6W3tcImlkXCI6XCI0YTU2OGQxMy1kY2NiLTQ4ZjItNmE1ZC1jMWE5OTZjMDFjOGRcIixcInBhbmVJZFwiOlwiODc1ZDhlYmItOWI5Ny1hMzEyLTQ4YTUtZWZhNmQ4MjE4NGQ1XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6U3ViUGFuZVwifSx7XCJpZFwiOlwiMDNlODcyZGItZDlkNi1jNjVlLTgwYmEtY2E3YWU0OWMwZGJmXCIsXCJwYW5lSWRcIjpcIjg3NWQ4ZWJiLTliOTctYTMxMi00OGE1LWVmYTZkODIxODRkNVwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlN1YlBhbmVcIn0se1wiaWRcIjpcIjI3NGY0MjMwLTYyMTktNDczNC02YmNhLTYxMTljZmY5NWY2OFwiLFwicGFuZUlkXCI6XCI4NzVkOGViYi05Yjk3LWEzMTItNDhhNS1lZmE2ZDgyMTg0ZDVcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdWJQYW5lXCJ9XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0HIntcImlkXCI6XCI0YTU2OGQxMy1kY2NiLTQ4ZjItNmE1ZC1jMWE5OTZjMDFjOGRcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS5zZWdtZW50LnByb3BlcnRpZXMucGFuZS50aXRsZVwiLFwidmlzaWJsZVwiOnRydWUsXCJwYXJlbnRQYW5lSWRcIjpcIjg3NWQ4ZWJiLTliOTctYTMxMi00OGE1LWVmYTZkODIxODRkNVwiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJoYXNNYXJnaW5zXCI6ZmFsc2UsXCJoYXNFeHBhbmRlclwiOnRydWUsXCJpbmZvVG9vbHRpcFwiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS5zZWdtZW50LnByb3BlcnRpZXMucGFuZS50aXRsZVwiLFwiZGVzY3JpcHRpb25cIjpbXCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS5zZWdtZW50LnByb3BlcnRpZXMucGFuZS50b29sdGlwXCJdfSxcIml0ZW1zXCI6W3tcImlkXCI6XCI5ZGQ1NjU4OS01NjgxLWM5NWMtODdmNC04MTk3OTQ2MDljYWJcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpWZWN0b3IzXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcIjRhNTY4ZDEzLWRjY2ItNDhmMi02YTVkLWMxYTk5NmMwMWM4ZFwiLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcIjQyZWYxNWM4LWVjMTktMzY1OC03ODg1LTQ3OGI2NzAzYWQ2Y1wiLFwidmFsdWVcIjp7XCJ4XCI6MCxcInlcIjowLFwielwiOjB9LFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS5zZWdtZW50LnByb3BlcnRpZXMua25vdC5wb3NpdGlvbi50aXRsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBhbmUuc2VnbWVudC5wcm9wZXJ0aWVzLmtub3QucG9zaXRpb24udG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZSxcImlzSW50ZWdlclwiOmZhbHNlfX1dLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0MIntcImlkXCI6XCIwM2U4NzJkYi1kOWQ2LWM2NWUtODBiYS1jYTdhZTQ5YzBkYmZcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS5zZWdtZW50LmN1cnZlLnByb3BlcnRpZXMucGFuZS50aXRsZVwiLFwidmlzaWJsZVwiOnRydWUsXCJwYXJlbnRQYW5lSWRcIjpcIjg3NWQ4ZWJiLTliOTctYTMxMi00OGE1LWVmYTZkODIxODRkNVwiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJoYXNNYXJnaW5zXCI6ZmFsc2UsXCJoYXNFeHBhbmRlclwiOnRydWUsXCJpbmZvVG9vbHRpcFwiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS5zZWdtZW50LmN1cnZlLnByb3BlcnRpZXMucGFuZS50aXRsZVwiLFwiZGVzY3JpcHRpb25cIjpbXCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS5zZWdtZW50LmN1cnZlLnByb3BlcnRpZXMucGFuZS50b29sdGlwXCJdfSxcIml0ZW1zXCI6W3tcImlkXCI6XCJiYjdkMDM0YS04Yjc3LTM1NjUtMzE4Yi1lODRiNWIzMGMwMTVcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCb29sZWFuXCIsXCJlbmFibGVcIjpmYWxzZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCIwM2U4NzJkYi1kOWQ2LWM2NWUtODBiYS1jYTdhZTQ5YzBkYmZcIixcInZhbHVlXCI6ZmFsc2UsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiMGVjNmRmNWQtNmFlMC0wNjRhLWFjMmYtNjUyZWU2ODVlMjkzXCIsXCJvcHRpb25zXCI6e1widmFyaWFudFwiOjAsXCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBhbmUuc2VnbWVudC5jdXJ2ZS5wcm9wZXJ0aWVzLm1lcmdlLnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS5zZWdtZW50LmN1cnZlLnByb3BlcnRpZXMubWVyZ2UudG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZX19LHtcImlkXCI6XCIwMzhkNTdlOC02M2FjLTJjMDQtZWM4Yy02NTBiOWE1NjUzNDhcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpEcm9wZG93blwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCIwM2U4NzJkYi1kOWQ2LWM2NWUtODBiYS1jYTdhZTQ5YzBkYmZcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCIzNDY1NThiNS01NDM0LWRmNDEtNjgyYy00Y2E3ZDI3MDNmMGFcIixcInZhbHVlXCI6MCxcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBhbmUuc2VnbWVudC5jdXJ2ZS5wcm9wZXJ0aWVzLnR5cGUudGl0bGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5wYW5lLnNlZ21lbnQuY3VydmUucHJvcGVydGllcy50eXBlLnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJkcm9wZG93bkl0ZW1zXCI6W3tcImxhYmVsXCI6XCJOb25lXCIsXCJ2YWx1ZVwiOjB9LHtcImxhYmVsXCI6XCJIZXJtaXRlXCIsXCJ2YWx1ZVwiOjF9XSxcIm1heFZpc2libGVFbnRyaWVzXCI6NX19XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0IIntcImlkXCI6XCIyNzRmNDIzMC02MjE5LTQ3MzQtNmJjYS02MTE5Y2ZmOTVmNjhcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmxpbmUucGFuZS5zZWdtZW50LmVhc2UucHJvcGVydGllcy5wYW5lLnRpdGxlXCIsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhcmVudFBhbmVJZFwiOlwiODc1ZDhlYmItOWI5Ny1hMzEyLTQ4YTUtZWZhNmQ4MjE4NGQ1XCIsXCJjb2xsYXBzZWRcIjpmYWxzZSxcImhhc01hcmdpbnNcIjpmYWxzZSxcImhhc0V4cGFuZGVyXCI6dHJ1ZSxcImluZm9Ub29sdGlwXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwubGluZS5wYW5lLnNlZ21lbnQuZWFzZS5wcm9wZXJ0aWVzLnBhbmUudGl0bGVcIixcImRlc2NyaXB0aW9uXCI6W1wicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBhbmUuc2VnbWVudC5lYXNlLnByb3BlcnRpZXMucGFuZS50b29sdGlwXCJdfSxcIml0ZW1zXCI6W3tcImlkXCI6XCIwOTE2MTQ3My1hZDYwLTQzNjQtMDU1Yy1hZGVkZTQwNjcxNTZcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpEcm9wZG93blwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCIyNzRmNDIzMC02MjE5LTQ3MzQtNmJjYS02MTE5Y2ZmOTVmNjhcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCJhYWRlZGJkZS1kY2Y5LWIzN2EtYzk3MS1iNTM1YzJkNzg1NWFcIixcInZhbHVlXCI6MCxcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBhbmUuc2VnbWVudC5lYXNlLnByb3BlcnRpZXMudHlwZS50aXRsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5saW5lLnBhbmUuc2VnbWVudC5lYXNlLnByb3BlcnRpZXMudHlwZS50b29sdGlwXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlLFwiZHJvcGRvd25JdGVtc1wiOlt7XCJsYWJlbFwiOlwiTGluZWFyXCIsXCJ2YWx1ZVwiOjB9XSxcIm1heFZpc2libGVFbnRyaWVzXCI6NX19XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0bIntcImlkXCI6XCJiNWZjYWE2YS0xNmJhLTY0ZmQtMjY5OC0xOTE0NTgxY2U3OGJcIixcInBhbmVUeXBlXCI6MSxcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLnJ1bGVyVG9vbC50aXRsZVwiLFwidmlzaWJsZVwiOmZhbHNlLFwiaXRlbXNcIjpbe1wiaWRcIjpcImViZGI0NDhmLTQ1YWYtOTM2Zi0xMjIzLWQ1OWJlZjc0ZjAxY1wiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlRleHRcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiYjVmY2FhNmEtMTZiYS02NGZkLTI2OTgtMTkxNDU4MWNlNzhiXCIsXCJ2YWx1ZVwiOlwiLS0tXCIsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwucnVsZXJUb29sLm1lYXN1cmVtZW50LnRpdGxlXCIsXCJib3JkZXJcIjp0cnVlLFwiYWxpZ25tZW50XCI6MH19LHtcImlkXCI6XCJhOGI4OWZjNS0zYzE3LTY3OWYtNzlhNy1hOTUyMzA4MzJlZGVcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpUZXh0XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImI1ZmNhYTZhLTE2YmEtNjRmZC0yNjk4LTE5MTQ1ODFjZTc4YlwiLFwidmFsdWVcIjpcIjAuMCBibG9ja3NcIixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ydWxlclRvb2wuZGlzdGFuY2UudGl0bGVcIixcImJvcmRlclwiOnRydWUsXCJhbGlnbm1lbnRcIjowfX0se1wiaWRcIjpcIjRiZDJjYThjLWU3NGYtYTk4My0wODRhLTBlMmI0ZGNiMWE5ZVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlZlY3RvcjNcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiYjVmY2FhNmEtMTZiYS02NGZkLTI2OTgtMTkxNDU4MWNlNzhiXCIsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiZWZiZTllZmMtNWVmZS1mOWQ1LWY2NDEtODAzMDgyZTY3ZjY3XCIsXCJ2YWx1ZVwiOntcInhcIjowLFwieVwiOjAsXCJ6XCI6MH0sXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwucnVsZXJUb29sLnN0YXJ0UG9pbnQudGl0bGVcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJpc0ludGVnZXJcIjpmYWxzZX19LHtcImlkXCI6XCIxODI4Y2NmZS02MmUyLWQ0MWEtZjk0NS1jNTFhNTIzMGQwMzFcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpWZWN0b3IzXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImI1ZmNhYTZhLTE2YmEtNjRmZC0yNjk4LTE5MTQ1ODFjZTc4YlwiLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcIjI4YTYzZjA1LWUzYjQtM2U5Ny01MjEzLTliZTFiYmE1MTY0MVwiLFwidmFsdWVcIjp7XCJ4XCI6MCxcInlcIjowLFwielwiOjB9LFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLnJ1bGVyVG9vbC5lbmRQb2ludC50aXRsZVwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZSxcImlzSW50ZWdlclwiOmZhbHNlfX0se1wiaWRcIjpcIjRkYzMzNmVkLWZiYzQtYWVmOC1kYjMzLTJhM2Q5M2VlNDQxYVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkRpdmlkZXJcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiYjVmY2FhNmEtMTZiYS02NGZkLTI2OTgtMTkxNDU4MWNlNzhiXCJ9LHtcImlkXCI6XCIzMGEyN2Y2OC1iYTlhLTA5MzMtYzVjYS0wMmFmNmQ3MGMwZDJcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCb29sZWFuXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImI1ZmNhYTZhLTE2YmEtNjRmZC0yNjk4LTE5MTQ1ODFjZTc4YlwiLFwidmFsdWVcIjpmYWxzZSxcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCI5NTVkMjRkMC01NzU0LThhZDEtNjM1YS01N2IzNjE1NzNkOTBcIixcIm9wdGlvbnNcIjp7XCJ2YXJpYW50XCI6MCxcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLnJ1bGVyVG9vbC5sb2NrWEF4aXMudGl0bGVcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2V9fSx7XCJpZFwiOlwiNWFkNWJjZWYtMzhkNy0wZjZjLTFkMmEtYmJkZDkwY2MzNWIxXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6Qm9vbGVhblwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJiNWZjYWE2YS0xNmJhLTY0ZmQtMjY5OC0xOTE0NTgxY2U3OGJcIixcInZhbHVlXCI6ZmFsc2UsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiZjM2ODVlNzYtMTM0MC00MjBjLTcyNzAtZWYyMDU3OTgwZmE1XCIsXCJvcHRpb25zXCI6e1widmFyaWFudFwiOjAsXCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ydWxlclRvb2wubG9ja1lBeGlzLnRpdGxlXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlfX0se1wiaWRcIjpcIjc5MWYwZmI5LTYyNzEtNzBjOS04MDFhLTRmMTRmNzRiMGU4YlwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJvb2xlYW5cIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiYjVmY2FhNmEtMTZiYS02NGZkLTI2OTgtMTkxNDU4MWNlNzhiXCIsXCJ2YWx1ZVwiOmZhbHNlLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcIjhmZGJkOWY1LWM4OTMtMGY4Yy0xNmYxLTJkNDM0OGQyZDNjYVwiLFwib3B0aW9uc1wiOntcInZhcmlhbnRcIjowLFwidGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwucnVsZXJUb29sLmxvY2taQXhpcy50aXRsZVwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZX19LHtcImlkXCI6XCI3MjA5YjVhOS0yZjcyLWI3YjgtZjc0Ni1jNWRhZmUxNGZhZTJcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpEaXZpZGVyXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImI1ZmNhYTZhLTE2YmEtNjRmZC0yNjk4LTE5MTQ1ODFjZTc4YlwifSx7XCJpZFwiOlwiM2ZhOWJlNzUtZGVjMi0zZjZhLThhYjQtM2E4NTM4OThhODkwXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6QnV0dG9uXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImI1ZmNhYTZhLTE2YmEtNjRmZC0yNjk4LTE5MTQ1ODFjZTc4YlwiLFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLnJ1bGVyVG9vbC5jbGVhclJ1bGVyLnRpdGxlXCJ9fV0sXCJpbmZvVG9vbHRpcFwiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLnJ1bGVyVG9vbC50aXRsZVwiLFwiZGVzY3JpcHRpb25cIjpbXCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLnJ1bGVyVG9vbC5kZXNjcmlwdGlvblwiLHtcImxpbmtcIjpcImh0dHBzOi8vYWthLm1zL0JlZHJvY2tFZGl0b3JSdWxlclRvb2xcIixcInRleHRcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwucnVsZXJUb29sLmxlYXJuTW9yZVwifV19LFwiYm91bmRUb29sSWRcIjpcImVkaXRvcjptb2RhbFRvb2w6cnVsZXJcIixcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0MIntcImlkXCI6XCJkZjk2YWEwMy04MzgzLTE5YWEtOGQ3Yy1kM2JlNzMzZTlmMTRcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmdvVG9NYXJrLnBhbmUubWFwUGFuZS5oZWFkaW5nXCIsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhcmVudFBhbmVJZFwiOlwiZWRpdG9yOnBhbmU6Z29Ub01hcmtcIixcImNvbGxhcHNlZFwiOmZhbHNlLFwiaWNvblwiOlwicGFjazovL3RleHR1cmVzL2VkaXRvci9Xb3JsZC5wbmdcIixcIml0ZW1zXCI6W3tcImlkXCI6XCIwMjI2MTE3OC03MzBhLTgwM2MtZTMyMS1kOTI1NjEwMDZiMDVcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpEcm9wZG93blwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJkZjk2YWEwMy04MzgzLTE5YWEtOGQ3Yy1kM2JlNzMzZTlmMTRcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCI0MjliMWZmYi1jZGVmLWIwYTgtNjI1OC01OWE5ODY5N2Q1YmZcIixcInZhbHVlXCI6MCxcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5nb1RvTWFyay5wYW5lLm1hcFNpemVcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJkcm9wZG93bkl0ZW1zXCI6W3tcImxhYmVsXCI6XCI2NCB4IDY0IGJsb2Nrc1wiLFwidmFsdWVcIjowfSx7XCJsYWJlbFwiOlwiMTI4IHggMTI4IGJsb2Nrc1wiLFwidmFsdWVcIjoxfSx7XCJsYWJlbFwiOlwiMjU2IHggMjU2IGJsb2Nrc1wiLFwidmFsdWVcIjoyfSx7XCJsYWJlbFwiOlwiNTEyIHggNTEyIGJsb2Nrc1wiLFwidmFsdWVcIjozfV0sXCJtYXhWaXNpYmxlRW50cmllc1wiOjV9fSx7XCJpZFwiOlwiY2U0ZjcwODItMmRmMC00NWQwLTI1NGItMWNjNWI3OGYwNWE4XCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6TWluaW1hcFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJkZjk2YWEwMy04MzgzLTE5YWEtOGQ3Yy1kM2JlNzMzZTlmMTRcIixcIm1hcElkXCI6XCJmNGQ3NmJlYi1hNTkwLTQ2ODYtOWEzNi02ZGJlMDMwZWJmNGVcIixcIm9wdGlvbnNcIjp7XCJtYXBJbWFnZVdpZHRoXCI6MzUsXCJtYXBJbWFnZUhlaWdodFwiOjM1LFwiaXNNZU1hcmtlclNob3duXCI6dHJ1ZSxcIm1hcmtlclR5cGVWaXNpYmlsaXR5XCI6e1wiMFwiOnRydWUsXCIxXCI6dHJ1ZSxcIjJcIjpmYWxzZX0sXCJjdXN0b21NYXJrZXJJY29uc1wiOnt9LFwiYWxpZ25tZW50XCI6MSxcImNsaWNrYWJsZVwiOnRydWV9fSx7XCJpZFwiOlwiNmRkZDA4ZDUtMDQ3ZC1mZTliLTliY2ItNmVkY2QzZTEzN2QzXCIsXCJwYW5lSWRcIjpcImRmOTZhYTAzLTgzODMtMTlhYS04ZDdjLWQzYmU3MzNlOWYxNFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlN1YlBhbmVcIn0se1wiaWRcIjpcIjI2MGY4NGMzLWIxOTYtNjQxYi1mOWYxLWM4NTdlYjNjZWQwN1wiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkRpdmlkZXJcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiZGY5NmFhMDMtODM4My0xOWFhLThkN2MtZDNiZTczM2U5ZjE0XCJ9XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0HIntcImlkXCI6XCJlZGl0b3I6cGFuZTpnb1RvTWFya1wiLFwicGFuZVR5cGVcIjoxLFwidGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IuZ29Ub01hcmsudGl0bGVcIixcInZpc2libGVcIjpmYWxzZSxcIml0ZW1zXCI6W3tcImlkXCI6XCJkZjk2YWEwMy04MzgzLTE5YWEtOGQ3Yy1kM2JlNzMzZTlmMTRcIixcInBhbmVJZFwiOlwiZWRpdG9yOnBhbmU6Z29Ub01hcmtcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdWJQYW5lXCJ9LHtcImlkXCI6XCI3ZWIzZWIzNi0zZTgzLWYxZjAtYzBjMS04NDI5MWI2MmVkNzJcIixcInBhbmVJZFwiOlwiZWRpdG9yOnBhbmU6Z29Ub01hcmtcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdWJQYW5lXCJ9LHtcImlkXCI6XCI2N2JlYWNmNC1mMDM2LTkwMTEtM2Y3NS1kNGRhN2JmMjcwOWJcIixcInBhbmVJZFwiOlwiZWRpdG9yOnBhbmU6Z29Ub01hcmtcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdWJQYW5lXCJ9XSxcImluZm9Ub29sdGlwXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IuZ29Ub01hcmsudGl0bGVcIixcImRlc2NyaXB0aW9uXCI6W1wicmVzb3VyY2VQYWNrLmVkaXRvci5nb1RvTWFyay50b29sdGlwXCIse1wibGlua1wiOlwiaHR0cHM6Ly9ha2EubXMvQmVkcm9ja0VkaXRvck5hdmlnYXRpb25QYW5lbFwiLFwidGV4dFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5oZWxwLmxlYXJuTW9yZVwifV19LFwiZHJhd2VyU3ViUGFuZUlkXCI6XCJkODRlNGQ3YS1kMjBkLWU2ZjMtM2VhOC01YzM3NDIwZTJlZmNcIixcImljb25cIjpcInBhY2s6Ly90ZXh0dXJlcy9lZGl0b3IvUGluXzI0LnBuZ1wiLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0JIntcImlkXCI6XCI2ZGRkMDhkNS0wNDdkLWZlOWItOWJjYi02ZWRjZDNlMTM3ZDNcIixcInBhbmVUeXBlXCI6MixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJkZjk2YWEwMy04MzgzLTE5YWEtOGQ3Yy1kM2JlNzMzZTlmMTRcIixcImNvbGxhcHNlZFwiOmZhbHNlLFwibGF5b3V0XCI6MSxcImhhc01hcmdpbnNcIjpmYWxzZSxcImhhc0V4cGFuZGVyXCI6ZmFsc2UsXCJpdGVtc1wiOlt7XCJpZFwiOlwiOWZiYWI0OWYtMmU3Ni00ODAzLTQ0YTItNmNlMjRlNWVjM2Y0XCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VmVjdG9yM1wiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCI2ZGRkMDhkNS0wNDdkLWZlOWItOWJjYi02ZWRjZDNlMTM3ZDNcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCI2MzhhNDhjZC02NzgxLWNiMjYtMjIwMC0zMTUyNmY3NTg3NjFcIixcInZhbHVlXCI6e1wieFwiOjAsXCJ5XCI6NjUsXCJ6XCI6MH0sXCJvcHRpb25zXCI6e1widG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5nb1RvTWFyay5wYW5lLmxvY2F0aW9uLnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJpc0ludGVnZXJcIjpmYWxzZSxcImhhc0NsZWFyQnV0dG9uXCI6ZmFsc2UsXCJtYXhYXCI6MzAwMDAwMDAsXCJtYXhZXCI6MzAwMDAwMDAsXCJtYXhaXCI6MzAwMDAwMDAsXCJtaW5YXCI6LTMwMDAwMDAwLFwibWluWVwiOi0zMDAwMDAwMCxcIm1pblpcIjotMzAwMDAwMDAsXCJzdHlsZVwiOntcIndpZHRoXCI6XCJHcm93XCIsXCJtaW5XaWR0aFwiOjEwfX19LHtcImlkXCI6XCJlMzA4NDA0Ny0xY2Y2LWRlNTctZTg3Ni1hNTY0ODEwNTRiY2FcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCdXR0b25cIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiNmRkZDA4ZDUtMDQ3ZC1mZTliLTliY2ItNmVkY2QzZTEzN2QzXCIsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IuZ29Ub01hcmsucGFuZS50ZWxlcG9ydFwiLFwiaWNvblwiOlwicGFjazovL3RleHR1cmVzL2VkaXRvci9UZWxlcG9ydC5wbmdcIixcImhpZGRlbkxhYmVsXCI6dHJ1ZSxcInNocmlua1RvSWNvblwiOnRydWUsXCJzdHlsZVwiOntcInZlcnRpY2FsQWxpZ25tZW50XCI6MX19fV0sXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0DIntcImlkXCI6XCI3ZWIzZWIzNi0zZTgzLWYxZjAtYzBjMS04NDI5MWI2MmVkNzJcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmdvVG9NYXJrLnBhbmUudXNlcnNQYW5lLmhlYWRpbmdcIixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJlZGl0b3I6cGFuZTpnb1RvTWFya1wiLFwiY29sbGFwc2VkXCI6dHJ1ZSxcImljb25cIjpcInBhY2s6Ly90ZXh0dXJlcy9lZGl0b3IvUGxheWVycy5wbmdcIixcIml0ZW1zXCI6W3tcImlkXCI6XCIxM2JlOGVkMS05ZDQzLTk1ZTMtMDkxNS03YzAxZGU3MWVhYjRcIixcInBhbmVJZFwiOlwiN2ViM2ViMzYtM2U4My1mMWYwLWMwYzEtODQyOTFiNjJlZDcyXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6TGlzdFBhbmVcIixcInZpc2libGVcIjp0cnVlLFwiZW5hYmxlXCI6dHJ1ZX1dLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0QIntcImlkXCI6XCIxM2JlOGVkMS05ZDQzLTk1ZTMtMDkxNS03YzAxZGU3MWVhYjRcIixcInBhbmVUeXBlXCI6NyxcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCI3ZWIzZWIzNi0zZTgzLWYxZjAtYzBjMS04NDI5MWI2MmVkNzJcIixcIml0ZW1zXCI6W3tcImlkXCI6XCJiZTBjZjJmNS04YjAyLWY3NjQtNDM0OC0wNjRjNGU0NjA3MjlcIixcInBhbmVJZFwiOlwiMTNiZThlZDEtOWQ0My05NWUzLTA5MTUtN2MwMWRlNzFlYWI0XCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6TGlzdFBhbmVTbG90XCIsXCJzZWxlY3RlZFwiOmZhbHNlLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwiZW50cmllc1wiOlt7XCJ0eXBlXCI6MixcInZhbHVlXCI6e1wicGF0aFwiOlwicGFjazovL3RleHR1cmVzL2VkaXRvci9QbGF5ZXIucG5nXCIsXCJ0eXBlXCI6Mn19LHtcInR5cGVcIjozLFwidmFsdWVcIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5nb1RvTWFyay5wYW5lLnVzZXJzUGFuZS5zZWxmXCIsXCJwcm9wc1wiOltcIkVkaXRvckJvdFwiXX19LHtcInR5cGVcIjoyLFwidmFsdWVcIjp7XCJwYXRoXCI6XCJkYXRhOmltYWdlL2JtcDtiYXNlNjQsUWswMkF3QUFBQUFBQURZQUFBQW9BQUFBRUFBQUFCQUFBQUFCQUJnQUFBQUFBQUFEQUFBVEN3QUFFd3NBQUFBQUFBQUFBQUFBLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vL1wiLFwidHlwZVwiOjB9fSx7XCJ0eXBlXCI6MCxcImljb25cIjpcInBhY2s6Ly90ZXh0dXJlcy9lZGl0b3IvVGVsZXBvcnQucG5nXCIsXCJlbmFibGVkXCI6ZmFsc2UsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmdvVG9NYXJrLnBhbmUudGVsZXBvcnRcIn1dfV0sXCJzbG90Q29uZmlnXCI6e1wiaGVpZ2h0XCI6NCxcImNsaWNrYWJsZVwiOmZhbHNlLFwib3V0bGluZVwiOnRydWUsXCJ2YXJpYW50XCI6MixcImVudHJ5TGF5b3V0XCI6e1wibWFpblNlY3Rpb25cIjpbe1widHlwZVwiOjIsXCJzaXplXCI6My4yfSx7XCJ0eXBlXCI6MyxcInNpemVcIjpcIkdyb3dcIixcImFsaWdubWVudFwiOjB9XSxcIm91dGVyU2VjdGlvblwiOlt7XCJ0eXBlXCI6MixcInNpemVcIjozLjYsXCJhbGlnbm1lbnRcIjoxfSx7XCJ0eXBlXCI6MCxcInNpemVcIjo0fV19fSxcImhlaWdodFwiOjIwLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0FIntcImlkXCI6XCI2N2JlYWNmNC1mMDM2LTkwMTEtM2Y3NS1kNGRhN2JmMjcwOWJcIixcInBhbmVUeXBlXCI6MixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJlZGl0b3I6cGFuZTpnb1RvTWFya1wiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJoYXNFeHBhbmRlclwiOmZhbHNlLFwiaXRlbXNcIjpbe1wiaWRcIjpcImVmN2E4OWY5LWIwMTctNTk2Yi1kMjQyLWM3M2UyZTRmY2M2ZlwiLFwicGFuZUlkXCI6XCI2N2JlYWNmNC1mMDM2LTkwMTEtM2Y3NS1kNGRhN2JmMjcwOWJcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdWJQYW5lXCJ9LHtcImlkXCI6XCI0YjBiY2VmZi00NDEwLTI2NTItOWVkNy1hY2FlMWJlNDQ4ZmNcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpEaXZpZGVyXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcIjY3YmVhY2Y0LWYwMzYtOTAxMS0zZjc1LWQ0ZGE3YmYyNzA5YlwifSx7XCJpZFwiOlwiOTZiNjE0MDAtOWZlNi04OGFmLWIzYjctNGE5YTI5ODgwN2Q3XCIsXCJwYW5lSWRcIjpcIjY3YmVhY2Y0LWYwMzYtOTAxMS0zZjc1LWQ0ZGE3YmYyNzA5YlwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkxpc3RQYW5lXCIsXCJ2aXNpYmxlXCI6dHJ1ZSxcImVuYWJsZVwiOnRydWV9XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0DIntcImlkXCI6XCJlMzVhY2I3Zi01YjdhLTYzMjktNDI0OS03OWJjMWIxOTIwOWFcIixcInBhbmVUeXBlXCI6MixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJuYXZpZ2F0aW9uOmRlbGV0ZUNvbmZpcm1cIixcImNvbGxhcHNlZFwiOmZhbHNlLFwiaGFzTWFyZ2luc1wiOmZhbHNlLFwiaGFzRXhwYW5kZXJcIjpmYWxzZSxcIml0ZW1zXCI6W3tcImlkXCI6XCIxZWM3MTAxYi1lZDE4LWMzNmYtYTNjNy1jY2Q1MGU2MjkyYmVcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpUZXh0XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImUzNWFjYjdmLTViN2EtNjMyOS00MjQ5LTc5YmMxYjE5MjA5YVwiLFwidmFsdWVcIjpcImVkaXRvci5zaGFyZWRVdGlscy5tb2RhbGRpYWxvZ2NvbmZpcm1hdGlvbi50aXRsZVwiLFwib3B0aW9uc1wiOntcImJvcmRlclwiOmZhbHNlLFwiYWxpZ25tZW50XCI6MH19XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0BIntcImlkXCI6XCJuYXZpZ2F0aW9uOmRlbGV0ZUNvbmZpcm1cIixcInBhbmVUeXBlXCI6NSxcInZpc2libGVcIjp0cnVlLFwiY29udGVudFBhbmVJZFwiOlwiZTM1YWNiN2YtNWI3YS02MzI5LTQyNDktNzliYzFiMTkyMDlhXCIsXCJjb250cm9sUGFuZUlkXCI6XCJhNGRjZDk4Mi0yZDZhLTRkMmEtZTk5YS0xZGZhMzk5YmM5YjlcIixcIndpZHRoXCI6ODAsXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0FIntcImlkXCI6XCJhNGRjZDk4Mi0yZDZhLTRkMmEtZTk5YS0xZGZhMzk5YmM5YjlcIixcInBhbmVUeXBlXCI6NCxcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJuYXZpZ2F0aW9uOmRlbGV0ZUNvbmZpcm1cIixcIml0ZW1zXCI6W3tcImlkXCI6XCIzZmE3NmRlYi00NzZiLWM5NTgtOWUzZi1kODI1NDUzNTY5MzNcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCdXR0b25cIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiYTRkY2Q5ODItMmQ2YS00ZDJhLWU5OWEtMWRmYTM5OWJjOWI5XCIsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcImVkaXRvci5zaGFyZWRVdGlscy5tb2RhbGRpYWxvZ2NvbmZpcm1hdGlvbi55ZXNcIixcInZhcmlhbnRcIjowfX0se1wiaWRcIjpcIjY1ZDI1MjVkLTNmNjAtYjI0Yi01Yjg0LTRkZjVjM2JjNmQ1MVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJ1dHRvblwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJhNGRjZDk4Mi0yZDZhLTRkMmEtZTk5YS0xZGZhMzk5YmM5YjlcIixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwiZWRpdG9yLnNoYXJlZFV0aWxzLm1vZGFsZGlhbG9nY29uZmlybWF0aW9uLmNhbmNlbFwiLFwidmFyaWFudFwiOjF9fV0sXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0DIntcImlkXCI6XCJlNTA2NDdmNy0wZGUwLWQ4YjEtMDJhOC03OTRjZmQ1MzQyZmRcIixcInBhbmVUeXBlXCI6MixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJuYXZpZ2F0aW9uOnNpbmdsZURlbGV0ZUNvbmZpcm1cIixcImNvbGxhcHNlZFwiOmZhbHNlLFwiaGFzTWFyZ2luc1wiOmZhbHNlLFwiaGFzRXhwYW5kZXJcIjpmYWxzZSxcIml0ZW1zXCI6W3tcImlkXCI6XCJkNjcxYmEyZC04MmMyLTIxZjQtNTk3My1hYTkzZDAxMzc1YmRcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpUZXh0XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImU1MDY0N2Y3LTBkZTAtZDhiMS0wMmE4LTc5NGNmZDUzNDJmZFwiLFwidmFsdWVcIjpcImVkaXRvci5zaGFyZWRVdGlscy5tb2RhbGRpYWxvZ2NvbmZpcm1hdGlvbi50aXRsZVwiLFwib3B0aW9uc1wiOntcImJvcmRlclwiOnRydWUsXCJhbGlnbm1lbnRcIjowfX1dLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0BIntcImlkXCI6XCJuYXZpZ2F0aW9uOnNpbmdsZURlbGV0ZUNvbmZpcm1cIixcInBhbmVUeXBlXCI6NSxcInZpc2libGVcIjp0cnVlLFwiY29udGVudFBhbmVJZFwiOlwiZTUwNjQ3ZjctMGRlMC1kOGIxLTAyYTgtNzk0Y2ZkNTM0MmZkXCIsXCJjb250cm9sUGFuZUlkXCI6XCJlNzcwMmM3Mi1lMzk3LWI3NTktYjM2Zi0xMWQwM2ZlZjg2YmVcIixcIndpZHRoXCI6ODAsXCJoZWlnaHRcIjozMCxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0FIntcImlkXCI6XCJlNzcwMmM3Mi1lMzk3LWI3NTktYjM2Zi0xMWQwM2ZlZjg2YmVcIixcInBhbmVUeXBlXCI6NCxcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJuYXZpZ2F0aW9uOnNpbmdsZURlbGV0ZUNvbmZpcm1cIixcIml0ZW1zXCI6W3tcImlkXCI6XCIxMjZkZjM4ZC01NTJmLTFhMWUtMTZlNS1jNTYwYzhmNmVmOWRcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCdXR0b25cIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiZTc3MDJjNzItZTM5Ny1iNzU5LWIzNmYtMTFkMDNmZWY4NmJlXCIsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcImVkaXRvci5zaGFyZWRVdGlscy5tb2RhbGRpYWxvZ2NvbmZpcm1hdGlvbi55ZXNcIixcInZhcmlhbnRcIjowfX0se1wiaWRcIjpcIjFiYjhiNDI2LTYwZmEtZTVhZi0wMGFlLTdjMTY1N2Y0NjM2MFwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJ1dHRvblwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJlNzcwMmM3Mi1lMzk3LWI3NTktYjM2Zi0xMWQwM2ZlZjg2YmVcIixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwiZWRpdG9yLnNoYXJlZFV0aWxzLm1vZGFsZGlhbG9nY29uZmlybWF0aW9uLmNhbmNlbFwiLFwidmFyaWFudFwiOjF9fV0sXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0HIntcImlkXCI6XCJlZjdhODlmOS1iMDE3LTU5NmItZDI0Mi1jNzNlMmU0ZmNjNmZcIixcInBhbmVUeXBlXCI6MixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCI2N2JlYWNmNC1mMDM2LTkwMTEtM2Y3NS1kNGRhN2JmMjcwOWJcIixcImNvbGxhcHNlZFwiOmZhbHNlLFwibGF5b3V0XCI6MSxcImhhc01hcmdpbnNcIjpmYWxzZSxcImhhc0V4cGFuZGVyXCI6ZmFsc2UsXCJpdGVtc1wiOlt7XCJpZFwiOlwiMDRiZWNmNzAtYTk1NS0zMmVkLTA4MWYtZTRhYzNhZGEzNTNmXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VGV4dFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJlZjdhODlmOS1iMDE3LTU5NmItZDI0Mi1jNzNlMmU0ZmNjNmZcIixcInZhbHVlXCI6XCJcIixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5nb1RvTWFyay5wYW5lLmxvY2F0aW9uUGFuZS5saXN0SGVhZGVyXCIsXCJib3JkZXJcIjpmYWxzZSxcImFsaWdubWVudFwiOjAsXCJzdHlsZVwiOntcIndpZHRoXCI6XCJHcm93XCIsXCJtaW5XaWR0aFwiOjAsXCJ2ZXJ0aWNhbEFsaWdubWVudFwiOjJ9fX0se1wiaWRcIjpcIjNhMTk4OTcyLWE0ZGQtOGNkMS03NTFlLTVjZjQxYWMxYmU5Y1wiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJ1dHRvblwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJlZjdhODlmOS1iMDE3LTU5NmItZDI0Mi1jNzNlMmU0ZmNjNmZcIixcIm9wdGlvbnNcIjp7XCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmdvVG9NYXJrLnBhbmUubG9jYXRpb25QYW5lLnN0b3JlXCIsXCJpY29uXCI6XCJwYWNrOi8vdGV4dHVyZXMvZWRpdG9yL3BsdXMucG5nXCIsXCJoaWRkZW5MYWJlbFwiOnRydWUsXCJzaHJpbmtUb0ljb25cIjp0cnVlfX1dLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0EIntcImlkXCI6XCI5NmI2MTQwMC05ZmU2LTg4YWYtYjNiNy00YTlhMjk4ODA3ZDdcIixcInBhbmVUeXBlXCI6NyxcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCI2N2JlYWNmNC1mMDM2LTkwMTEtM2Y3NS1kNGRhN2JmMjcwOWJcIixcIml0ZW1zXCI6W10sXCJzbG90Q29uZmlnXCI6e1wiaGVpZ2h0XCI6NC40LFwiY2xpY2thYmxlXCI6dHJ1ZSxcInZhcmlhbnRcIjoxLFwiZW50cnlMYXlvdXRcIjp7XCJtYWluU2VjdGlvblwiOlt7XCJ0eXBlXCI6MSxcInNpemVcIjozLjZ9LHtcInR5cGVcIjoyLFwic2l6ZVwiOjMuMn0se1widHlwZVwiOjMsXCJzaXplXCI6XCJHcm93XCIsXCJhbGlnbm1lbnRcIjowfV0sXCJvdXRlclNlY3Rpb25cIjpbe1widHlwZVwiOjAsXCJzaXplXCI6NH1dfX0sXCJoZWlnaHRcIjoyMCxcInZpZXdTb3J0VHlwZVwiOlwibGlzdFBhbmUuYVRvWlwiLFwidmlld0NvbnRyb2xQYW5lSWRcIjpcIjBjMGQ5OWVkLWI1NWUtY2I2Ny02OGVmLWY1MjkxZDI1Nzc3OVwiLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0DIntcImlkXCI6XCIwYzBkOTllZC1iNTVlLWNiNjctNjhlZi1mNTI5MWQyNTc3NzlcIixcInZpc2libGVcIjp0cnVlLFwicGFuZVR5cGVcIjo5LFwic29ydE9wdGlvbnNcIjpbXCJsaXN0UGFuZS5hVG9aXCIsXCJsaXN0UGFuZS56VG9BXCJdLFwibm90aWZ5RmlsdGVyQ2hhbmdlXCI6dHJ1ZSxcImZpbHRlckZsYWdcIjoxLFwicmVuZGVySW5saW5lXCI6ZmFsc2UsXCJhY3Rpb25zXCI6W3tcImlkXCI6XCJjaGVja1wiLFwiaWNvblwiOlwiYWN0aXZhdGVJY29uXCIsXCJsYWJlbFwiOlwiXCJ9LHtcImlkXCI6XCJkZWxldGVcIixcImljb25cIjpcInRyYXNoQ2FuSWNvblwiLFwibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IuZ29Ub01hcmsucGFuZS5sb2NhdGlvblBhbmUuZGVsZXRlXCJ9XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0BIntcImlkXCI6XCJkODRlNGQ3YS1kMjBkLWU2ZjMtM2VhOC01YzM3NDIwZTJlZmNcIixcIml0ZW1zXCI6W10sXCJwYW5lVHlwZVwiOjIsXCJwYXJlbnRQYW5lSWRcIjpcImVkaXRvcjpwYW5lOmdvVG9NYXJrXCIsXCJ2aXNpYmxlXCI6ZmFsc2UsXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0FIntcImlkXCI6XCJlZGl0b3I6cGFuZTpndWlkZVBsYW5lc0ludHJvZHVjdGlvblwiLFwicGFuZVR5cGVcIjoxMCxcInRpdGxlXCI6XCJlZGl0b3IuaW50cm9kdWN0aW9uLmd1aWRlUGxhbmVzLnRpdGxlXCIsXCJ2aXNpYmxlXCI6ZmFsc2UsXCJ0YWJzXCI6W3tcImlkXCI6XCJ0YWIxXCIsXCJsYWJlbFwiOlwiZWRpdG9yLmludHJvZHVjdGlvbi5ndWlkZVBsYW5lcy50YWIxLnRpdGxlXCIsXCJjb250ZW50SWRcIjpcIjk5Y2JlODY1LTkxNGItNzFhMi05YjZkLWYyZDczMDQ3NmVkYlwiLFwiY29udGVudEhlYWRlclwiOlwiZWRpdG9yLmludHJvZHVjdGlvbi5ndWlkZVBsYW5lcy50YWIxLnRpdGxlXCIsXCJjb250ZW50SW1hZ2VcIjpcInBhY2s6Ly90ZXh0dXJlcy9lZGl0b3IvR3VpZGVQbGFuZXMtSW50cm9UYWIxLmdpZlwifSx7XCJpZFwiOlwidGFiMlwiLFwibGFiZWxcIjpcImVkaXRvci5pbnRyb2R1Y3Rpb24uZ3VpZGVQbGFuZXMudGFiMi50aXRsZVwiLFwiY29udGVudElkXCI6XCJiNmFkN2JmZC05MTBhLTkyNDMtM2MxMy1jMDhiOTcxNjE5MzZcIixcImNvbnRlbnRIZWFkZXJcIjpcImVkaXRvci5pbnRyb2R1Y3Rpb24uZ3VpZGVQbGFuZXMudGFiMi50aXRsZVwiLFwiY29udGVudEltYWdlXCI6XCJwYWNrOi8vdGV4dHVyZXMvZWRpdG9yL0d1aWRlUGxhbmVzLUludHJvVGFiMi5naWZcIn1dLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0EIntcImlkXCI6XCI5OWNiZTg2NS05MTRiLTcxYTItOWI2ZC1mMmQ3MzA0NzZlZGJcIixcInBhbmVUeXBlXCI6MixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJlZGl0b3I6cGFuZTpndWlkZVBsYW5lc0ludHJvZHVjdGlvblwiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJoYXNNYXJnaW5zXCI6dHJ1ZSxcImhhc0V4cGFuZGVyXCI6ZmFsc2UsXCJpdGVtc1wiOlt7XCJpZFwiOlwiYTJkNmE3YmQtY2Y0Zi0wNGU1LTViNWYtYzhlMGM3MzZjYTg2XCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VGV4dFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCI5OWNiZTg2NS05MTRiLTcxYTItOWI2ZC1mMmQ3MzA0NzZlZGJcIixcInZhbHVlXCI6e1wiaWRcIjpcImVkaXRvci5pbnRyb2R1Y3Rpb24uZ3VpZGVQbGFuZXMudGFiMS5jb250ZW50XCIsXCJwcm9wc1wiOltcIlt+Km5ld0xpbmV+XVt+Km5ld0xpbmV+XVwiXX0sXCJvcHRpb25zXCI6e1wiYm9yZGVyXCI6ZmFsc2UsXCJhbGlnbm1lbnRcIjowfX1dLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0EIntcImlkXCI6XCJiNmFkN2JmZC05MTBhLTkyNDMtM2MxMy1jMDhiOTcxNjE5MzZcIixcInBhbmVUeXBlXCI6MixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJlZGl0b3I6cGFuZTpndWlkZVBsYW5lc0ludHJvZHVjdGlvblwiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJoYXNNYXJnaW5zXCI6dHJ1ZSxcImhhc0V4cGFuZGVyXCI6ZmFsc2UsXCJpdGVtc1wiOlt7XCJpZFwiOlwiYTk0OTk2MWUtZDY1Ny0xYTRhLTIyZjItNjgwZjRiYjQwOTlhXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VGV4dFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJiNmFkN2JmZC05MTBhLTkyNDMtM2MxMy1jMDhiOTcxNjE5MzZcIixcInZhbHVlXCI6e1wiaWRcIjpcImVkaXRvci5pbnRyb2R1Y3Rpb24uZ3VpZGVQbGFuZXMudGFiMi5jb250ZW50XCIsXCJwcm9wc1wiOltcIlt+Km5ld0xpbmV+XVt+Km5ld0xpbmV+XVwiXX0sXCJvcHRpb25zXCI6e1wiYm9yZGVyXCI6ZmFsc2UsXCJhbGlnbm1lbnRcIjowfX1dLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0QIntcImlkXCI6XCJlZGl0b3I6cGFuZTpndWlkZVBsYW5lc1wiLFwicGFuZVR5cGVcIjoxLFwidGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwuZ3VpZGVQbGFuZXMucGFuZS50aXRsZVwiLFwidmlzaWJsZVwiOmZhbHNlLFwiaXRlbXNcIjpbe1wiaWRcIjpcIjdkNjBmNDhmLTczNzktZjIxOS1iNDk1LTY1ZmZlMjU3MGYzZFwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkRyb3Bkb3duXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImVkaXRvcjpwYW5lOmd1aWRlUGxhbmVzXCIsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiYTc4MmU3YWUtNjRiOS1kZmE1LTk0NGUtZjYzYjE0NGVmMGQ5XCIsXCJ2YWx1ZVwiOi0xLFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLmRyb3Bkb3duLmFkZFBsYW5lLnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLmRyb3Bkb3duLmFkZFBsYW5lLnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJkcm9wZG93bkl0ZW1zXCI6W3tcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLmRyb3Bkb3duLmFkZFBsYW5lLnBsYWNlaG9sZGVyXCIsXCJ2YWx1ZVwiOi0xfSx7XCJsYWJlbFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ndWlkZVBsYW5lcy5wbGFuZVR5cGUuZ2xvYmFsSG9yaXpvbnRhbFwiLFwidmFsdWVcIjoxfSx7XCJsYWJlbFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ndWlkZVBsYW5lcy5wbGFuZVR5cGUuZ2xvYmFsVmVydGljYWxYXCIsXCJ2YWx1ZVwiOjJ9LHtcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLnBsYW5lVHlwZS5nbG9iYWxWZXJ0aWNhbFpcIixcInZhbHVlXCI6MH1dLFwibWF4VmlzaWJsZUVudHJpZXNcIjo1fX0se1wiaWRcIjpcImVkaXRvcjpndWlkZVBsYW5lczpyZW5kZXJTZXR0aW5nc1wiLFwicGFuZUlkXCI6XCJlZGl0b3I6cGFuZTpndWlkZVBsYW5lc1wiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlN1YlBhbmVcIn0se1wiaWRcIjpcImRmYzU1MDAwLTU5MWMtNTE4My02YjU0LTQyYmVlZTM5MzAxMlwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlRleHRcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiZWRpdG9yOnBhbmU6Z3VpZGVQbGFuZXNcIixcInZhbHVlXCI6XCJcIixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ndWlkZVBsYW5lcy5zZWN0aW9uLmd1aWRlcy50aXRsZVwiLFwiYm9yZGVyXCI6ZmFsc2UsXCJhbGlnbm1lbnRcIjowfX0se1wiaWRcIjpcIjEwNGNiODQwLTk5MWUtYzI5MS1kNWU0LWZhNWRiMWExODUyMFwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkRpdmlkZXJcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiZWRpdG9yOnBhbmU6Z3VpZGVQbGFuZXNcIn0se1wiaWRcIjpcImVkaXRvcjpndWlkZVBsYW5lczpndWlkZXNcIixcInBhbmVJZFwiOlwiZWRpdG9yOnBhbmU6Z3VpZGVQbGFuZXNcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdWJQYW5lXCJ9XSxcImNvbnRlbnRCYWRnZUlkXCI6XCJlZGl0b3I6Z3VpZGVQbGFuZXNcIixcImluZm9Ub29sdGlwXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwuZ3VpZGVQbGFuZXMucGFuZS50aXRsZVwiLFwiZGVzY3JpcHRpb25cIjpbXCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLnBhbmUudG9vbHRpcFwiLFt7XCJ0ZXh0XCI6XCJlZGl0b3IuaW50cm9kdWN0aW9uLnRpdGxlXCIsXCJhY3Rpb25JZFwiOlwiYTVkZGEyODktOTEwOC1iMjViLWYwNDUtZWRlNzczMzI1MDI2XCJ9LHtcImxpbmtcIjpcImh0dHBzOi8vYWthLm1zL0JlZHJvY2tFZGl0b3JHdWlkZVBsYW5lc1wiLFwidGV4dFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5oZWxwLmxlYXJuTW9yZVwifV1dfSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0MIntcImlkXCI6XCJlZGl0b3I6Z3VpZGVQbGFuZXM6cmVuZGVyU2V0dGluZ3NcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLnN1YlBhbmUucmVuZGVyU2V0dGluZ3MudGl0bGVcIixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJlZGl0b3I6cGFuZTpndWlkZVBsYW5lc1wiLFwiY29sbGFwc2VkXCI6dHJ1ZSxcImhhc0V4cGFuZGVyXCI6dHJ1ZSxcIml0ZW1zXCI6W3tcImlkXCI6XCI5M2FmZjAyMC00NTg5LWVjNzktMGM3NC05MWQyMjEzZjRhYjNcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCb29sZWFuXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImVkaXRvcjpndWlkZVBsYW5lczpyZW5kZXJTZXR0aW5nc1wiLFwidmFsdWVcIjpmYWxzZSxcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCI3NmExMzIxZC0wZGMxLTY5YWEtNTI0ZS01YmY4NGIxZDM0NDhcIixcIm9wdGlvbnNcIjp7XCJ2YXJpYW50XCI6MCxcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLmZpZWxkLmhpZGVBbGxHdWlkZXMudGl0bGVcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2V9fSx7XCJpZFwiOlwiNTA2YmMwYzctMTBjZC1hMDQ2LWNmNjAtYzU3ZDZkN2NlYzk5XCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6RHJvcGRvd25cIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiZWRpdG9yOmd1aWRlUGxhbmVzOnJlbmRlclNldHRpbmdzXCIsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiMzJhY2IzZDMtODAwMS1hOWIwLTA3MTYtMWRlYjU5NjlhMDA4XCIsXCJ2YWx1ZVwiOjE2LFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLmRyb3Bkb3duLmdyaWRSZXNvbHV0aW9uLnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLmRyb3Bkb3duLmdyaWRSZXNvbHV0aW9uLnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJkcm9wZG93bkl0ZW1zXCI6W3tcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLmRyb3Bkb3duLmdyaWRSZXNvbHV0aW9uLm5vbmVcIixcInZhbHVlXCI6MH0se1wibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwuZ3VpZGVQbGFuZXMuZHJvcGRvd24uZ3JpZFJlc29sdXRpb24ub25lQmxvY2tcIixcInZhbHVlXCI6MX0se1wibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwuZ3VpZGVQbGFuZXMuZHJvcGRvd24uZ3JpZFJlc29sdXRpb24uZm91ckJsb2Nrc1wiLFwidmFsdWVcIjo0fSx7XCJsYWJlbFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ndWlkZVBsYW5lcy5kcm9wZG93bi5ncmlkUmVzb2x1dGlvbi5laWdodEJsb2Nrc1wiLFwidmFsdWVcIjo4fSx7XCJsYWJlbFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ndWlkZVBsYW5lcy5kcm9wZG93bi5ncmlkUmVzb2x1dGlvbi5zaXh0ZWVuQmxvY2tzXCIsXCJ2YWx1ZVwiOjE2fV0sXCJtYXhWaXNpYmxlRW50cmllc1wiOjV9fV0sXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0CIntcImlkXCI6XCJlZGl0b3I6Z3VpZGVQbGFuZXM6Z3VpZGVzXCIsXCJwYW5lVHlwZVwiOjIsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhcmVudFBhbmVJZFwiOlwiZWRpdG9yOnBhbmU6Z3VpZGVQbGFuZXNcIixcImNvbGxhcHNlZFwiOmZhbHNlLFwiaGFzTWFyZ2luc1wiOmZhbHNlLFwiaGFzRXhwYW5kZXJcIjpmYWxzZSxcIml0ZW1zXCI6W10sXCJzdWJQYW5lVmlld0NvbnRyb2xQYW5lSWRcIjpcImQ4ODBlYTUwLTU2MmItOGRkNy05MDk1LWQ3OWEyY2JhNjBmY1wiLFwic3ViUGFuZVZpZXdTb3J0VHlwZVwiOlwiZGVmYXVsdFwiLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0PIntcImlkXCI6XCJkODgwZWE1MC01NjJiLThkZDctOTA5NS1kNzlhMmNiYTYwZmNcIixcInZpc2libGVcIjp0cnVlLFwicGFuZVR5cGVcIjo5LFwic29ydE9wdGlvbnNcIjpbXCJkZWZhdWx0XCIsXCJhVG9aXCIsXCJ6VG9BXCJdLFwicmVuZGVySW5saW5lXCI6ZmFsc2UsXCJub3RpZnlGaWx0ZXJDaGFuZ2VcIjpmYWxzZSxcInNvcnRMYWJlbHNcIjpbe1widmFsdWVcIjpcImRlZmF1bHRcIixcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLnZpZXdDb250cm9sLnNvcnQub2xkZXN0TmV3ZXN0XCJ9LHtcInZhbHVlXCI6XCJhVG9aXCIsXCJsYWJlbFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ndWlkZVBsYW5lcy52aWV3Q29udHJvbC5zb3J0LmFUb1pcIn0se1widmFsdWVcIjpcInpUb0FcIixcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLnZpZXdDb250cm9sLnNvcnQuelRvQVwifV0sXCJmaWx0ZXJGbGFnXCI6MyxcImFjdGlvbnNcIjpbe1wiaWRcIjpcImNoZWNrLWFsbFwiLFwiaWNvblwiOlwiYWN0aXZhdGVJY29uXCIsXCJsYWJlbFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ndWlkZVBsYW5lcy52aWV3Q29udHJvbC5jaGVja0FsbC50aXRsZVwifSx7XCJpZFwiOlwiZGVsZXRlXCIsXCJpY29uXCI6XCJ0cmFzaENhbkljb25cIixcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLnZpZXdDb250cm9sLmRlbGV0ZUNoZWNrZWQudGl0bGVcIixcImRpc2FibGVkXCI6dHJ1ZX0se1wiaWRcIjpcIm1lbnUtbmV3XCIsXCJpY29uXCI6XCJwbGFuZXNJY29uXCIsXCJsYWJlbFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ndWlkZVBsYW5lcy52aWV3Q29udHJvbC5uZXdQbGFuZS50aXRsZVwiLFwiZGlzcGxheUluTWVudVwiOnRydWUsXCJzdWJtZW51XCI6W3tcImlkXCI6XCJtZW51LW5ldy1nbG9iYWwtaG9yaXpvbnRhbFwiLFwiaWNvblwiOlwicGxhbmVzSWNvblwiLFwibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwuZ3VpZGVQbGFuZXMucGxhbmVUeXBlLmdsb2JhbEhvcml6b250YWxcIn0se1wiaWRcIjpcIm1lbnUtbmV3LWdsb2JhbC12ZXJ0aWNhbC14XCIsXCJpY29uXCI6XCJwbGFuZXNJY29uXCIsXCJsYWJlbFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50b29sUmFpbC5ndWlkZVBsYW5lcy5wbGFuZVR5cGUuZ2xvYmFsVmVydGljYWxYXCJ9LHtcImlkXCI6XCJtZW51LW5ldy1nbG9iYWwtdmVydGljYWwtelwiLFwiaWNvblwiOlwicGxhbmVzSWNvblwiLFwibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwuZ3VpZGVQbGFuZXMucGxhbmVUeXBlLmdsb2JhbFZlcnRpY2FsWlwifV19LHtcImlkXCI6XCJtZW51LWhpZGVcIixcImljb25cIjpcImV5ZUNsb3NlZEljb25cIixcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRvb2xSYWlsLmd1aWRlUGxhbmVzLnZpZXdDb250cm9sLmhpZGVDaGVja2VkLnRpdGxlXCIsXCJkaXNhYmxlZFwiOnRydWUsXCJkaXNwbGF5SW5NZW51XCI6dHJ1ZX0se1wiaWRcIjpcIm1lbnUtc2hvd1wiLFwiaWNvblwiOlwiZXllSWNvblwiLFwibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwuZ3VpZGVQbGFuZXMudmlld0NvbnRyb2wuc2hvd0NoZWNrZWQudGl0bGVcIixcImRpc2FibGVkXCI6dHJ1ZSxcImRpc3BsYXlJbk1lbnVcIjp0cnVlfSx7XCJpZFwiOlwibWVudS1kZWxldGVcIixcImljb25cIjpcInRyYXNoQ2FuSWNvblwiLFwibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IudG9vbFJhaWwuZ3VpZGVQbGFuZXMudmlld0NvbnRyb2wuZGVsZXRlQ2hlY2tlZC50aXRsZVwiLFwiZGlzYWJsZWRcIjp0cnVlLFwiZGlzcGxheUluTWVudVwiOnRydWV9XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0HIntcImlkXCI6XCJhZTcxMzJhNi1iOWJjLWE0ZDItYWM5OC0yNWQ1NWJmN2M2NGFcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmxvY2F0ZS5sb2NhdGV0eXBlLnRpdGxlXCIsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhcmVudFBhbmVJZFwiOlwiZWRpdG9yOnBhbmU6bG9jYXRlXCIsXCJjb2xsYXBzZWRcIjpmYWxzZSxcIml0ZW1zXCI6W3tcImlkXCI6XCI0OTJlMzk3MS05NjVhLWIyYTAtOGU1ZC02ZTAxOTQ5YjJiNjdcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpEcm9wZG93blwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJhZTcxMzJhNi1iOWJjLWE0ZDItYWM5OC0yNWQ1NWJmN2M2NGFcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCJlNGFhMWQ4My0wMGY3LTI0ZTQtMWRhMi1iODkyMjg2Zjc5M2NcIixcInZhbHVlXCI6MCxcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5sb2NhdGUubG9jYXRldHlwZS50aXRsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5sb2NhdGUubG9jYXRldHlwZS50b29sdGlwXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlLFwiZHJvcGRvd25JdGVtc1wiOlt7XCJsYWJlbFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5sb2NhdGUubG9jYXRldHlwZS5iaW9tZVwiLFwidmFsdWVcIjowfV0sXCJtYXhWaXNpYmxlRW50cmllc1wiOjV9fSx7XCJpZFwiOlwiNjFmZmI3YTQtZmY2OS1jZDc4LWQ0YmEtYjk3ZDhhODVkNjhkXCIsXCJwYW5lSWRcIjpcImFlNzEzMmE2LWI5YmMtYTRkMi1hYzk4LTI1ZDU1YmY3YzY0YVwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlN1YlBhbmVcIn1dLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0FIntcImlkXCI6XCJlZGl0b3I6cGFuZTpsb2NhdGVcIixcInBhbmVUeXBlXCI6MSxcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmxvY2F0ZS50aXRsZVwiLFwidmlzaWJsZVwiOmZhbHNlLFwiaXRlbXNcIjpbe1wiaWRcIjpcImFlNzEzMmE2LWI5YmMtYTRkMi1hYzk4LTI1ZDU1YmY3YzY0YVwiLFwicGFuZUlkXCI6XCJlZGl0b3I6cGFuZTpsb2NhdGVcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdWJQYW5lXCJ9LHtcImlkXCI6XCIxZGM4YWQ0Ny1kOGZmLWEzMDMtOWZmNi0wMTE4MTViNzI5MjZcIixcInBhbmVJZFwiOlwiZWRpdG9yOnBhbmU6bG9jYXRlXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOmZhbHNlLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlN1YlBhbmVcIn1dLFwiaW5mb1Rvb2x0aXBcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5sb2NhdGUudGl0bGVcIixcImRlc2NyaXB0aW9uXCI6W1wicmVzb3VyY2VQYWNrLmVkaXRvci5sb2NhdGUudG9vbHRpcFwiLHtcImxpbmtcIjpcImh0dHBzOi8vYWthLm1zL0JlZHJvY2tFZGl0b3JMb2NhdGVcIixcInRleHRcIjpcInJlc291cmNlUGFjay5lZGl0b3IuaGVscC5sZWFybk1vcmVcIn1dfSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf04IntcImlkXCI6XCI2MWZmYjdhNC1mZjY5LWNkNzgtZDRiYS1iOTdkOGE4NWQ2OGRcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmxvY2F0ZS5iaW9tZS50aXRsZVwiLFwidmlzaWJsZVwiOnRydWUsXCJwYXJlbnRQYW5lSWRcIjpcImFlNzEzMmE2LWI5YmMtYTRkMi1hYzk4LTI1ZDU1YmY3YzY0YVwiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJpdGVtc1wiOlt7XCJpZFwiOlwiYmM1OGQwMjUtODA3Ny05ZDFiLWVlOTktNDM0MWEwNzVlNGEwXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6Q29tYm9Cb3hcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiNjFmZmI3YTQtZmY2OS1jZDc4LWQ0YmEtYjk3ZDhhODVkNjhkXCIsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiM2E3MzQwMWUtMTY5NS0xNWU1LTM2NDUtZWQyMTJkZjdhNmE5XCIsXCJ2YWx1ZVwiOlwiaWNlX2NhdmVzXCIsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IubG9jYXRlLmJpb21lLnRpdGxlXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlLFwiZGF0YVR5cGVcIjowLFwiZGVmYXVsdFZhbHVlXCI6XCJpY2VfY2F2ZXNcIixcImVudHJpZXNcIjpbe1wibGFiZWxcIjpcImJpb21lLmljZV9jYXZlcy5uYW1lXCIsXCJ2YWx1ZVwiOlwiaWNlX2NhdmVzXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5wYWxlX2dhcmRlbi5uYW1lXCIsXCJ2YWx1ZVwiOlwicGFsZV9nYXJkZW5cIn0se1wibGFiZWxcIjpcImJpb21lLmNoZXJyeV9ncm92ZS5uYW1lXCIsXCJ2YWx1ZVwiOlwiY2hlcnJ5X2dyb3ZlXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5kcmlwc3RvbmVfY2F2ZXMubmFtZVwiLFwidmFsdWVcIjpcImRyaXBzdG9uZV9jYXZlc1wifSx7XCJsYWJlbFwiOlwiYmlvbWUubHVzaF9jYXZlcy5uYW1lXCIsXCJ2YWx1ZVwiOlwibHVzaF9jYXZlc1wifSx7XCJsYWJlbFwiOlwiYmlvbWUubWVhZG93Lm5hbWVcIixcInZhbHVlXCI6XCJtZWFkb3dcIn0se1wibGFiZWxcIjpcImJpb21lLnNub3d5X3Nsb3Blcy5uYW1lXCIsXCJ2YWx1ZVwiOlwic25vd3lfc2xvcGVzXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS53YXJwZWRfZm9yZXN0Lm5hbWVcIixcInZhbHVlXCI6XCJ3YXJwZWRfZm9yZXN0XCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5qYWdnZWRfcGVha3MubmFtZVwiLFwidmFsdWVcIjpcImphZ2dlZF9wZWFrc1wifSx7XCJsYWJlbFwiOlwiYmlvbWUuY3JpbXNvbl9mb3Jlc3QubmFtZVwiLFwidmFsdWVcIjpcImNyaW1zb25fZm9yZXN0XCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5kZWVwX2RhcmsubmFtZVwiLFwidmFsdWVcIjpcImRlZXBfZGFya1wifSx7XCJsYWJlbFwiOlwiYmlvbWUuc291bHNhbmRfdmFsbGV5Lm5hbWVcIixcInZhbHVlXCI6XCJzb3Vsc2FuZF92YWxsZXlcIn0se1wibGFiZWxcIjpcImJpb21lLm1lc2FfcGxhdGVhdV9tdXRhdGVkLm5hbWVcIixcInZhbHVlXCI6XCJtZXNhX3BsYXRlYXVfbXV0YXRlZFwifSx7XCJsYWJlbFwiOlwiYmlvbWUubWVzYV9wbGF0ZWF1X3N0b25lX211dGF0ZWQubmFtZVwiLFwidmFsdWVcIjpcIm1lc2FfcGxhdGVhdV9zdG9uZV9tdXRhdGVkXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5zYXZhbm5hX211dGF0ZWQubmFtZVwiLFwidmFsdWVcIjpcInNhdmFubmFfbXV0YXRlZFwifSx7XCJsYWJlbFwiOlwiYmlvbWUuZXh0cmVtZV9oaWxsc19wbHVzX3RyZWVzX211dGF0ZWQubmFtZVwiLFwidmFsdWVcIjpcImV4dHJlbWVfaGlsbHNfcGx1c190cmVlc19tdXRhdGVkXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5yZWR3b29kX3RhaWdhX211dGF0ZWQubmFtZVwiLFwidmFsdWVcIjpcInJlZHdvb2RfdGFpZ2FfbXV0YXRlZFwifSx7XCJsYWJlbFwiOlwiYmlvbWUuY29sZF90YWlnYV9tdXRhdGVkLm5hbWVcIixcInZhbHVlXCI6XCJjb2xkX3RhaWdhX211dGF0ZWRcIn0se1wibGFiZWxcIjpcImJpb21lLmJpcmNoX2ZvcmVzdF9oaWxsc19tdXRhdGVkLm5hbWVcIixcInZhbHVlXCI6XCJiaXJjaF9mb3Jlc3RfaGlsbHNfbXV0YXRlZFwifSx7XCJsYWJlbFwiOlwiYmlvbWUuYmlyY2hfZm9yZXN0X211dGF0ZWQubmFtZVwiLFwidmFsdWVcIjpcImJpcmNoX2ZvcmVzdF9tdXRhdGVkXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5qdW5nbGVfZWRnZV9tdXRhdGVkLm5hbWVcIixcInZhbHVlXCI6XCJqdW5nbGVfZWRnZV9tdXRhdGVkXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5pY2VfcGxhaW5zX3NwaWtlcy5uYW1lXCIsXCJ2YWx1ZVwiOlwiaWNlX3BsYWluc19zcGlrZXNcIn0se1wibGFiZWxcIjpcImJpb21lLmZsb3dlcl9mb3Jlc3QubmFtZVwiLFwidmFsdWVcIjpcImZsb3dlcl9mb3Jlc3RcIn0se1wibGFiZWxcIjpcImJpb21lLmV4dHJlbWVfaGlsbHNfbXV0YXRlZC5uYW1lXCIsXCJ2YWx1ZVwiOlwiZXh0cmVtZV9oaWxsc19tdXRhdGVkXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5ncm92ZS5uYW1lXCIsXCJ2YWx1ZVwiOlwiZ3JvdmVcIn0se1wibGFiZWxcIjpcImJpb21lLnRhaWdhX211dGF0ZWQubmFtZVwiLFwidmFsdWVcIjpcInRhaWdhX211dGF0ZWRcIn0se1wibGFiZWxcIjpcImJpb21lLmRlc2VydF9tdXRhdGVkLm5hbWVcIixcInZhbHVlXCI6XCJkZXNlcnRfbXV0YXRlZFwifSx7XCJsYWJlbFwiOlwiYmlvbWUuYmFtYm9vX2p1bmdsZS5uYW1lXCIsXCJ2YWx1ZVwiOlwiYmFtYm9vX2p1bmdsZVwifSx7XCJsYWJlbFwiOlwiYmlvbWUuZGVlcF9mcm96ZW5fb2NlYW4ubmFtZVwiLFwidmFsdWVcIjpcImRlZXBfZnJvemVuX29jZWFuXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5mcm96ZW5fb2NlYW4ubmFtZVwiLFwidmFsdWVcIjpcImZyb3plbl9vY2VhblwifSx7XCJsYWJlbFwiOlwiYmlvbWUuZGVzZXJ0Lm5hbWVcIixcInZhbHVlXCI6XCJkZXNlcnRcIn0se1wibGFiZWxcIjpcImJpb21lLmRlZXBfY29sZF9vY2Vhbi5uYW1lXCIsXCJ2YWx1ZVwiOlwiZGVlcF9jb2xkX29jZWFuXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5sdWtld2FybV9vY2Vhbi5uYW1lXCIsXCJ2YWx1ZVwiOlwibHVrZXdhcm1fb2NlYW5cIn0se1wibGFiZWxcIjpcImJpb21lLm1lc2EubmFtZVwiLFwidmFsdWVcIjpcIm1lc2FcIn0se1wibGFiZWxcIjpcImJpb21lLnNhdmFubmFfcGxhdGVhdS5uYW1lXCIsXCJ2YWx1ZVwiOlwic2F2YW5uYV9wbGF0ZWF1XCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5qdW5nbGVfbXV0YXRlZC5uYW1lXCIsXCJ2YWx1ZVwiOlwianVuZ2xlX211dGF0ZWRcIn0se1wibGFiZWxcIjpcImJpb21lLm1lc2FfcGxhdGVhdV9zdG9uZS5uYW1lXCIsXCJ2YWx1ZVwiOlwibWVzYV9wbGF0ZWF1X3N0b25lXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5zYXZhbm5hLm5hbWVcIixcInZhbHVlXCI6XCJzYXZhbm5hXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5jb2xkX3RhaWdhLm5hbWVcIixcInZhbHVlXCI6XCJjb2xkX3RhaWdhXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5yb29mZWRfZm9yZXN0X211dGF0ZWQubmFtZVwiLFwidmFsdWVcIjpcInJvb2ZlZF9mb3Jlc3RfbXV0YXRlZFwifSx7XCJsYWJlbFwiOlwiYmlvbWUuYmlyY2hfZm9yZXN0X2hpbGxzLm5hbWVcIixcInZhbHVlXCI6XCJiaXJjaF9mb3Jlc3RfaGlsbHNcIn0se1wibGFiZWxcIjpcImJpb21lLmJpcmNoX2ZvcmVzdC5uYW1lXCIsXCJ2YWx1ZVwiOlwiYmlyY2hfZm9yZXN0XCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5tZXNhX2JyeWNlLm5hbWVcIixcInZhbHVlXCI6XCJtZXNhX2JyeWNlXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5zdG9uZV9iZWFjaC5uYW1lXCIsXCJ2YWx1ZVwiOlwic3RvbmVfYmVhY2hcIn0se1wibGFiZWxcIjpcImJpb21lLm11c2hyb29tX2lzbGFuZC5uYW1lXCIsXCJ2YWx1ZVwiOlwibXVzaHJvb21faXNsYW5kXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5kZWVwX29jZWFuLm5hbWVcIixcInZhbHVlXCI6XCJkZWVwX29jZWFuXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5wbGFpbnMubmFtZVwiLFwidmFsdWVcIjpcInBsYWluc1wifSx7XCJsYWJlbFwiOlwiYmlvbWUuc3VsZnVyX2NhdmVzLm5hbWVcIixcInZhbHVlXCI6XCJzdWxmdXJfY2F2ZXNcIn0se1wibGFiZWxcIjpcImJpb21lLnNhdmFubmFfcGxhdGVhdV9tdXRhdGVkLm5hbWVcIixcInZhbHVlXCI6XCJzYXZhbm5hX3BsYXRlYXVfbXV0YXRlZFwifSx7XCJsYWJlbFwiOlwiYmlvbWUuanVuZ2xlX2hpbGxzLm5hbWVcIixcInZhbHVlXCI6XCJqdW5nbGVfaGlsbHNcIn0se1wibGFiZWxcIjpcImJpb21lLmNvbGRfb2NlYW4ubmFtZVwiLFwidmFsdWVcIjpcImNvbGRfb2NlYW5cIn0se1wibGFiZWxcIjpcImJpb21lLm1lZ2FfdGFpZ2EubmFtZVwiLFwidmFsdWVcIjpcIm1lZ2FfdGFpZ2FcIn0se1wibGFiZWxcIjpcImJpb21lLmZyb3plbl9wZWFrcy5uYW1lXCIsXCJ2YWx1ZVwiOlwiZnJvemVuX3BlYWtzXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5qdW5nbGUubmFtZVwiLFwidmFsdWVcIjpcImp1bmdsZVwifSx7XCJsYWJlbFwiOlwiYmlvbWUuZGVlcF93YXJtX29jZWFuLm5hbWVcIixcInZhbHVlXCI6XCJkZWVwX3dhcm1fb2NlYW5cIn0se1wibGFiZWxcIjpcImJpb21lLmV4dHJlbWVfaGlsbHMubmFtZVwiLFwidmFsdWVcIjpcImV4dHJlbWVfaGlsbHNcIn0se1wibGFiZWxcIjpcImJpb21lLmV4dHJlbWVfaGlsbHNfZWRnZS5uYW1lXCIsXCJ2YWx1ZVwiOlwiZXh0cmVtZV9oaWxsc19lZGdlXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5jb2xkX3RhaWdhX2hpbGxzLm5hbWVcIixcInZhbHVlXCI6XCJjb2xkX3RhaWdhX2hpbGxzXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS50YWlnYV9oaWxscy5uYW1lXCIsXCJ2YWx1ZVwiOlwidGFpZ2FfaGlsbHNcIn0se1wibGFiZWxcIjpcImJpb21lLnN3YW1wbGFuZF9tdXRhdGVkLm5hbWVcIixcInZhbHVlXCI6XCJzd2FtcGxhbmRfbXV0YXRlZFwifSx7XCJsYWJlbFwiOlwiYmlvbWUuc3VuZmxvd2VyX3BsYWlucy5uYW1lXCIsXCJ2YWx1ZVwiOlwic3VuZmxvd2VyX3BsYWluc1wifSx7XCJsYWJlbFwiOlwiYmlvbWUuZGVzZXJ0X2hpbGxzLm5hbWVcIixcInZhbHVlXCI6XCJkZXNlcnRfaGlsbHNcIn0se1wibGFiZWxcIjpcImJpb21lLm11c2hyb29tX2lzbGFuZF9zaG9yZS5uYW1lXCIsXCJ2YWx1ZVwiOlwibXVzaHJvb21faXNsYW5kX3Nob3JlXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5jb2xkX2JlYWNoLm5hbWVcIixcInZhbHVlXCI6XCJjb2xkX2JlYWNoXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5pY2VfcGxhaW5zLm5hbWVcIixcInZhbHVlXCI6XCJpY2VfcGxhaW5zXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5yb29mZWRfZm9yZXN0Lm5hbWVcIixcInZhbHVlXCI6XCJyb29mZWRfZm9yZXN0XCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5pY2VfbW91bnRhaW5zLm5hbWVcIixcInZhbHVlXCI6XCJpY2VfbW91bnRhaW5zXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5kYXBwbGVkX2ZvcmVzdC5uYW1lXCIsXCJ2YWx1ZVwiOlwiZGFwcGxlZF9mb3Jlc3RcIn0se1wibGFiZWxcIjpcImJpb21lLmxlZ2FjeV9mcm96ZW5fb2NlYW4ubmFtZVwiLFwidmFsdWVcIjpcImxlZ2FjeV9mcm96ZW5fb2NlYW5cIn0se1wibGFiZWxcIjpcImJpb21lLmZyb3plbl9yaXZlci5uYW1lXCIsXCJ2YWx1ZVwiOlwiZnJvemVuX3JpdmVyXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5tZWdhX3RhaWdhX2hpbGxzLm5hbWVcIixcInZhbHVlXCI6XCJtZWdhX3RhaWdhX2hpbGxzXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5tYW5ncm92ZV9zd2FtcC5uYW1lXCIsXCJ2YWx1ZVwiOlwibWFuZ3JvdmVfc3dhbXBcIn0se1wibGFiZWxcIjpcImJpb21lLnRoZV9lbmQubmFtZVwiLFwidmFsdWVcIjpcInRoZV9lbmRcIn0se1wibGFiZWxcIjpcImJpb21lLmJhbWJvb19qdW5nbGVfaGlsbHMubmFtZVwiLFwidmFsdWVcIjpcImJhbWJvb19qdW5nbGVfaGlsbHNcIn0se1wibGFiZWxcIjpcImJpb21lLm1lc2FfcGxhdGVhdS5uYW1lXCIsXCJ2YWx1ZVwiOlwibWVzYV9wbGF0ZWF1XCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5leHRyZW1lX2hpbGxzX3BsdXNfdHJlZXMubmFtZVwiLFwidmFsdWVcIjpcImV4dHJlbWVfaGlsbHNfcGx1c190cmVlc1wifSx7XCJsYWJlbFwiOlwiYmlvbWUuYmVhY2gubmFtZVwiLFwidmFsdWVcIjpcImJlYWNoXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5oZWxsLm5hbWVcIixcInZhbHVlXCI6XCJoZWxsXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5yaXZlci5uYW1lXCIsXCJ2YWx1ZVwiOlwicml2ZXJcIn0se1wibGFiZWxcIjpcImJpb21lLmp1bmdsZV9lZGdlLm5hbWVcIixcInZhbHVlXCI6XCJqdW5nbGVfZWRnZVwifSx7XCJsYWJlbFwiOlwiYmlvbWUuc3dhbXBsYW5kLm5hbWVcIixcInZhbHVlXCI6XCJzd2FtcGxhbmRcIn0se1wibGFiZWxcIjpcImJpb21lLndhcm1fb2NlYW4ubmFtZVwiLFwidmFsdWVcIjpcIndhcm1fb2NlYW5cIn0se1wibGFiZWxcIjpcImJpb21lLnJlZHdvb2RfdGFpZ2FfaGlsbHNfbXV0YXRlZC5uYW1lXCIsXCJ2YWx1ZVwiOlwicmVkd29vZF90YWlnYV9oaWxsc19tdXRhdGVkXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS50YWlnYS5uYW1lXCIsXCJ2YWx1ZVwiOlwidGFpZ2FcIn0se1wibGFiZWxcIjpcImJpb21lLmZvcmVzdF9oaWxscy5uYW1lXCIsXCJ2YWx1ZVwiOlwiZm9yZXN0X2hpbGxzXCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5zdG9ueV9wZWFrcy5uYW1lXCIsXCJ2YWx1ZVwiOlwic3RvbnlfcGVha3NcIn0se1wibGFiZWxcIjpcImJpb21lLmJhc2FsdF9kZWx0YXMubmFtZVwiLFwidmFsdWVcIjpcImJhc2FsdF9kZWx0YXNcIn0se1wibGFiZWxcIjpcImJpb21lLmRlZXBfbHVrZXdhcm1fb2NlYW4ubmFtZVwiLFwidmFsdWVcIjpcImRlZXBfbHVrZXdhcm1fb2NlYW5cIn0se1wibGFiZWxcIjpcImJpb21lLmZvcmVzdC5uYW1lXCIsXCJ2YWx1ZVwiOlwiZm9yZXN0XCJ9LHtcImxhYmVsXCI6XCJiaW9tZS5vY2Vhbi5uYW1lXCIsXCJ2YWx1ZVwiOlwib2NlYW5cIn1dfX0se1wiaWRcIjpcImQzM2EzZGM0LTM5ODctMjU2ZS1jYmIyLTE4MmMzNTAyMzRhOVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJ1dHRvblwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCI2MWZmYjdhNC1mZjY5LWNkNzgtZDRiYS1iOTdkOGE4NWQ2OGRcIixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5sb2NhdGUuYmlvbWUuZmluZFwiLFwiaWNvblwiOlwicGluSWNvblwifX1dLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0EIntcImlkXCI6XCIxZGM4YWQ0Ny1kOGZmLWEzMDMtOWZmNi0wMTE4MTViNzI5MjZcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmxvY2F0ZS5yZXN1bHRzLnRpdGxlXCIsXCJ2aXNpYmxlXCI6ZmFsc2UsXCJwYXJlbnRQYW5lSWRcIjpcImVkaXRvcjpwYW5lOmxvY2F0ZVwiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJpdGVtc1wiOlt7XCJpZFwiOlwiYWYwZjQ2NjItN2MxNS1hM2RkLWRkZmQtOWJlZjc3MzM4YTMxXCIsXCJwYW5lSWRcIjpcIjFkYzhhZDQ3LWQ4ZmYtYTMwMy05ZmY2LTAxMTgxNWI3MjkyNlwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlN1YlBhbmVcIn0se1wiaWRcIjpcImRiYjVmOTlhLWNmMmEtN2I1YS0xOWQ5LTU5YjZiMjJjNWI5NVwiLFwicGFuZUlkXCI6XCIxZGM4YWQ0Ny1kOGZmLWEzMDMtOWZmNi0wMTE4MTViNzI5MjZcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdWJQYW5lXCJ9XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0IIntcImlkXCI6XCJhZjBmNDY2Mi03YzE1LWEzZGQtZGRmZC05YmVmNzczMzhhMzFcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmxvY2F0ZS5yZXN1bHRzLmZvdW5kYXQudGl0bGVcIixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCIxZGM4YWQ0Ny1kOGZmLWEzMDMtOWZmNi0wMTE4MTViNzI5MjZcIixcImNvbGxhcHNlZFwiOmZhbHNlLFwiaXRlbXNcIjpbe1wiaWRcIjpcIjRhZGNkMTgyLWI0OWQtNTQxNi1kYjdhLTJjZWQ4ZWMzZTFlNFwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlRleHRcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiYWYwZjQ2NjItN2MxNS1hM2RkLWRkZmQtOWJlZjc3MzM4YTMxXCIsXCJ2YWx1ZVwiOlwiXCIsXCJvcHRpb25zXCI6e1wiYm9yZGVyXCI6dHJ1ZSxcImFsaWdubWVudFwiOjB9fSx7XCJpZFwiOlwiM2E1Y2RlODItMmJhYi0zNThmLWJkYmMtYWJlY2M1ODk0ZGFmXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VmVjdG9yM1wiLFwiZW5hYmxlXCI6ZmFsc2UsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiYWYwZjQ2NjItN2MxNS1hM2RkLWRkZmQtOWJlZjc3MzM4YTMxXCIsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiNDcxYTQ3MzgtYzRmMi03MmRlLWRiZDAtYThhMDI1OWUzMzYwXCIsXCJ2YWx1ZVwiOntcInhcIjowLFwieVwiOjAsXCJ6XCI6MH0sXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IubG9jYXRlLnJlc3VsdHMuZm91bmRhdFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZSxcImlzSW50ZWdlclwiOmZhbHNlfX0se1wiaWRcIjpcImYyODJiOGMxLTYxZTItMDlkOS04YmFlLTJhMmViMmQ5ODczOFwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkJ1dHRvblwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJhZjBmNDY2Mi03YzE1LWEzZGQtZGRmZC05YmVmNzczMzhhMzFcIixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5sb2NhdGUucmVzdWx0cy5nb3RvXCJ9fV0sXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0EIntcImlkXCI6XCJkYmI1Zjk5YS1jZjJhLTdiNWEtMTlkOS01OWI2YjIyYzViOTVcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmxvY2F0ZS5yZXN1bHRzLm5vdGZvdW5kLnRpdGxlXCIsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhcmVudFBhbmVJZFwiOlwiMWRjOGFkNDctZDhmZi1hMzAzLTlmZjYtMDExODE1YjcyOTI2XCIsXCJjb2xsYXBzZWRcIjpmYWxzZSxcIml0ZW1zXCI6W3tcImlkXCI6XCJjNTA0YjYxYy05MmIwLTNkNGYtNTY0Zi03YWM5NGQ5YTZjODJcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpUZXh0XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImRiYjVmOTlhLWNmMmEtN2I1YS0xOWQ5LTU5YjZiMjJjNWI5NVwiLFwidmFsdWVcIjpcInJlc291cmNlUGFjay5lZGl0b3IubG9jYXRlLnJlc3VsdHMubm90Zm91bmRcIixcIm9wdGlvbnNcIjp7XCJib3JkZXJcIjp0cnVlLFwiYWxpZ25tZW50XCI6MH19XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0dIntcImlkXCI6XCJlZGl0b3I6cGFuZTp0aW1lT2ZEYXlcIixcInBhbmVUeXBlXCI6MSxcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRpbWVPZkRheS50aXRsZVwiLFwidmlzaWJsZVwiOmZhbHNlLFwiaXRlbXNcIjpbe1wiaWRcIjpcImNkOWFiMTAyLWE4OWEtNjU5ZC0wNjdmLTNhODRlMzMxZGRkYlwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkRyb3Bkb3duXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImVkaXRvcjpwYW5lOnRpbWVPZkRheVwiLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcImM3ZThiOTNkLTM3NWQtMGYwMS1lMDQ4LTFkYzAzMjEwYTI5ZFwiLFwidmFsdWVcIjowLFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRpbWVPZkRheS5jbG9ja1R5cGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3IudGltZU9mRGF5LmNsb2NrVHlwZS50b29sdGlwXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlLFwiZHJvcGRvd25JdGVtc1wiOlt7XCJsYWJlbFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50aW1lT2ZEYXkuMjRockNsb2NrXCIsXCJ2YWx1ZVwiOjB9LHtcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRpbWVPZkRheS4xMmhyQ2xvY2tcIixcInZhbHVlXCI6MX0se1wibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IudGltZU9mRGF5Lm1pbmVjcmFmdENsb2NrXCIsXCJ2YWx1ZVwiOjJ9XSxcIm1heFZpc2libGVFbnRyaWVzXCI6NX19LHtcImlkXCI6XCI3MDg2MTdiMi1jOGEyLTZkZDgtOGM0OS1jZWY3ZTgwMWUwZTdcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdHJpbmdcIixcImVuYWJsZVwiOmZhbHNlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImVkaXRvcjpwYW5lOnRpbWVPZkRheVwiLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcIjM1OTdiZDQxLTRmMzAtYzBkNi00ZjQwLTA2OTJkMGYyNjg5NlwiLFwidmFsdWVcIjpcIjEyOjAwIFAuTS5cIixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50aW1lT2ZEYXkuY3VycmVudFRpbWVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3IudGltZU9mRGF5LmN1cnJlbnRUaW1lLnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2V9fSx7XCJpZFwiOlwiMGFiNTAwZjEtNmYwZi0yOGEwLTc0ZjAtNTYwNDJmZGY1Y2I3XCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6RHJvcGRvd25cIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiZWRpdG9yOnBhbmU6dGltZU9mRGF5XCIsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiMWM4YjdkZTItMGJmYS1mMWE5LWIzYjAtOWVhZmE5N2RkOWNlXCIsXCJ2YWx1ZVwiOjIsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IudGltZU9mRGF5LmRheWxpZ2h0Q3ljbGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3IudGltZU9mRGF5LmRheWxpZ2h0Q3ljbGUudG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZSxcImRyb3Bkb3duSXRlbXNcIjpbe1wibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IuZXhwb3J0UHJvamVjdC5jaGVhdHNTZXR0aW5ncy5kYXlsaWdodEN5Y2xlLm5vcm1hbFwiLFwidmFsdWVcIjowfSx7XCJsYWJlbFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5leHBvcnRQcm9qZWN0LmNoZWF0c1NldHRpbmdzLmRheWxpZ2h0Q3ljbGUuYWx3YXlzRGF5XCIsXCJ2YWx1ZVwiOjF9LHtcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmV4cG9ydFByb2plY3QuY2hlYXRzU2V0dGluZ3MuZGF5bGlnaHRDeWNsZS5sb2NrVGltZVwiLFwidmFsdWVcIjoyfV0sXCJtYXhWaXNpYmxlRW50cmllc1wiOjV9fSx7XCJpZFwiOlwiMTNmODMxYjAtYmI4MC1jNzkzLWE5MzEtZjc0ZGE2MmE3YzBjXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6RGl2aWRlclwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJlZGl0b3I6cGFuZTp0aW1lT2ZEYXlcIn0se1wiaWRcIjpcIjEyYjE0MjRkLThjMGMtYmU0YS04Nzc4LWRiNWRiODNjMDVmNVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkRyb3Bkb3duXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImVkaXRvcjpwYW5lOnRpbWVPZkRheVwiLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcIjQ3MjZkZmFkLTYwZDgtNWJmNi01MDYyLWYxNGNmMDI1NWU0M1wiLFwidmFsdWVcIjoxMDAwMDEsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IudGltZU9mRGF5LmRyb3BEb3duLnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRpbWVPZkRheS5kcm9wRG93bi50b29sdGlwXCIsXCJoaWRkZW5MYWJlbFwiOmZhbHNlLFwiZHJvcGRvd25JdGVtc1wiOlt7XCJsYWJlbFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50aW1lT2ZEYXkuZHJvcERvd24ubm9uZVwiLFwidmFsdWVcIjoxMDAwMDF9LHtcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRpbWVPZkRheS5kcm9wRG93bi5kYXlcIixcInZhbHVlXCI6MTAwMH0se1wibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IudGltZU9mRGF5LmRyb3BEb3duLm5vb25cIixcInZhbHVlXCI6NjAwMH0se1wibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IudGltZU9mRGF5LmRyb3BEb3duLnN1bnNldFwiLFwidmFsdWVcIjoxMjAwMH0se1wibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IudGltZU9mRGF5LmRyb3BEb3duLm5pZ2h0XCIsXCJ2YWx1ZVwiOjEzMDAwfSx7XCJsYWJlbFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci50aW1lT2ZEYXkuZHJvcERvd24ubWlkbmlnaHRcIixcInZhbHVlXCI6MTgwMDB9LHtcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRpbWVPZkRheS5kcm9wRG93bi5zdW5yaXNlXCIsXCJ2YWx1ZVwiOjIzMDAwfV0sXCJtYXhWaXNpYmxlRW50cmllc1wiOjV9fSx7XCJpZFwiOlwiOTM5ZTliMjAtMzI4ZS03YmVlLWIwZWEtY2Y1MjgzZGNiZTY2XCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6TnVtYmVyXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImVkaXRvcjpwYW5lOnRpbWVPZkRheVwiLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcIjkxNGVhYTZjLTg2NmMtYjgwMy1jM2U1LWRjYzI4YjI2ZGNmNlwiLFwidmFsdWVcIjowLFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRpbWVPZkRheS5jdXN0b21UaW1lXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRpbWVPZkRheS5jdXN0b21UaW1lLnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJ2YXJpYW50XCI6MSxcIm1pblwiOjAsXCJtYXhcIjoyMzk5OSxcImlzSW50ZWdlclwiOnRydWV9fV0sXCJpbmZvVG9vbHRpcFwiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnRpbWVPZkRheS50aXRsZVwiLFwiZGVzY3JpcHRpb25cIjpbXCJyZXNvdXJjZVBhY2suZWRpdG9yLnRpbWVPZkRheS50b29sdGlwXCIse1wibGlua1wiOlwiaHR0cHM6Ly9ha2EubXMvQmVkcm9ja0VkaXRvclRpbWVPZkRheVNldHRpbmdzXCIsXCJ0ZXh0XCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmhlbHAubGVhcm5Nb3JlXCJ9XX0sXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0NIntcImlkXCI6XCJlZGl0b3I6cGFuZTphZ2Z4U2V0dGluZ3NCaW9tZVwiLFwicGFuZVR5cGVcIjoxLFwidGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IuYWdmeC5wYW5lLnRpdGxlXCIsXCJ2aXNpYmxlXCI6ZmFsc2UsXCJpdGVtc1wiOlt7XCJpZFwiOlwiY2JjZmZiNjMtMzNmNS1kMWFjLWU0ZjctYmFhMWYyNzI1NDY5XCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6Qm9vbGVhblwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJlZGl0b3I6cGFuZTphZ2Z4U2V0dGluZ3NCaW9tZVwiLFwidmFsdWVcIjpmYWxzZSxcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCJkZTQwMTFkZC1jMGUxLTNlMTctNzhhMi02MWFkMjgzOWE2ZGJcIixcIm9wdGlvbnNcIjp7XCJ2YXJpYW50XCI6MSxcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmFnZngucGFuZS5kZWZlcnJlZFRvZ2dsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5hZ2Z4LnBhbmUuZGVmZXJyZWRUb2dnbGUudG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZX19LHtcImlkXCI6XCJjMWU4MDY1OC0yM2E0LTlkN2MtNjI1Yi00YzFjOTlmZjhkZjdcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpUZXh0XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImVkaXRvcjpwYW5lOmFnZnhTZXR0aW5nc0Jpb21lXCIsXCJ2YWx1ZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5hZ2Z4LnBhbmUuZW5hYmxlVGV4dFwiLFwib3B0aW9uc1wiOntcImJvcmRlclwiOnRydWUsXCJhbGlnbm1lbnRcIjowfX0se1wiaWRcIjpcIjNiNGNjYjFjLTY1YzgtYzFlNi0wMTQ1LTE4Zjk0ZDk3MzhjMlwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlRleHRcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6ZmFsc2UsXCJwYW5lSWRcIjpcImVkaXRvcjpwYW5lOmFnZnhTZXR0aW5nc0Jpb21lXCIsXCJ2YWx1ZVwiOlwiVGhlIGN1cnJlbnQgU2V0dGluZyBHcm91cCBpcyBhIGdsb2JhbCBjb25maWd1cmF0aW9uIGFuZCBpcyBub3QgY29uZmlndXJhYmxlIG9uIGEgcGVyLWJpb21lIGJhc2lzXCIsXCJvcHRpb25zXCI6e1wiYm9yZGVyXCI6dHJ1ZSxcImFsaWdubWVudFwiOjB9fSx7XCJpZFwiOlwiZWEzMWEzMzctOTFhNS0xYmIwLTI4MDEtOTZiNTQ0YmZlYzg4XCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VGV4dFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJlZGl0b3I6cGFuZTphZ2Z4U2V0dGluZ3NCaW9tZVwiLFwidmFsdWVcIjpcIlwiLFwib3B0aW9uc1wiOntcImJvcmRlclwiOnRydWUsXCJhbGlnbm1lbnRcIjowfX1dLFwiaW5mb1Rvb2x0aXBcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5hZ2Z4LnBhbmUudGl0bGVcIixcImRlc2NyaXB0aW9uXCI6W3tcImxpbmtcIjpcImh0dHBzOi8vYWthLm1zL0JlZHJvY2tFZGl0b3JEZWZlcnJlZExpZ2h0aW5nXCIsXCJ0ZXh0XCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLmhlbHAubGVhcm5Nb3JlXCJ9XX0sXCJtb2RhbE92ZXJsYXlNYXBcIjp7XCJkMTI5OGY1Ny04ZGY0LTlkZDktYTAzMy1iZDhmMGIwOTViMDZcIjp7XCJpZFwiOlwiZDEyOThmNTctOGRmNC05ZGQ5LWEwMzMtYmQ4ZjBiMDk1YjA2XCIsXCJwYW5lVHlwZVwiOjMsXCJ2aXNpYmxlXCI6dHJ1ZSxcImNvbnRlbnRQYW5lSWRcIjpcIjIwMGY2NGNlLTAxMDUtMjQxYS04OTg3LWMyZWJhMjE0NDc0ZlwifX0sXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0DIntcImlkXCI6XCIyMDBmNjRjZS0wMTA1LTI0MWEtODk4Ny1jMmViYTIxNDQ3NGZcIixcInBhbmVUeXBlXCI6MixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJkMTI5OGY1Ny04ZGY0LTlkZDktYTAzMy1iZDhmMGIwOTViMDZcIixcImNvbGxhcHNlZFwiOmZhbHNlLFwiaGFzTWFyZ2luc1wiOnRydWUsXCJoYXNFeHBhbmRlclwiOmZhbHNlLFwiaXRlbXNcIjpbe1wiaWRcIjpcIjRkMTUyMjhkLTZjNTUtNjAxNS01MjE3LWJkYzc3YjJlYmZlZVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlRleHRcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiMjAwZjY0Y2UtMDEwNS0yNDFhLTg5ODctYzJlYmEyMTQ0NzRmXCIsXCJ2YWx1ZVwiOlwiZWRpdG9yLnZpYnJhbnRWaXN1YWxzLnBhbmUuZ3JhcGhpY3NQcm9ncmVzc1wiLFwib3B0aW9uc1wiOntcImJvcmRlclwiOmZhbHNlLFwiYWxpZ25tZW50XCI6MX19XSxcInR5cGVcIjoxfSIKARZFZGl0b3I6OlNlcnZlclVYRXZlbnRzAAA=',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0BIntcImlkXCI6XCJkMTI5OGY1Ny04ZGY0LTlkZDktYTAzMy1iZDhmMGIwOTViMDZcIixcInBhbmVUeXBlXCI6MyxcInZpc2libGVcIjp0cnVlLFwiY29udGVudFBhbmVJZFwiOlwiMjAwZjY0Y2UtMDEwNS0yNDFhLTg5ODctYzJlYmEyMTQ0NzRmXCIsXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::CursorServiceChangeStatePayload',
        b64: 'BWJsb2NrBWJsb2NrBnNoYXJlZAEAAP0/AAD9PwAAAAAAAP0/AAEFAAAAAAAAAAAAAAAAAAAAAQRub25l',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::RpcCallPayload',
        b64: 'EkNsaWVudFRlbGVtZXRyeVJwYw10b29sQWN0aXZhdGVkAAAAAAAAAAAbGmVkaXRvcjptb2RhbFRvb2w6c2VsZWN0aW9u',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E01vZGFsVG9vbDpTZWxlY3Rpb24GdXBkYXRlAR0iZWRpdG9yOm1vZGFsVG9vbDpzZWxlY3Rpb24iCgAAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiYjA4NWZmNTQtMTIyMi0yYjQxLTQ1ZGEtYjdhOWVjNjY1NjBhXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAV8ie1widHlwZVwiOjEsXCJpZFwiOlwiMTc2OTk0ODAtZTBhMS00ZmIyLWRlYjctODJlMzJiNjQ2NTNlXCIsXCJhY3Rpb25UeXBlXCI6XCJOb0FyZ3NBY3Rpb25cIn0iCgEaRWRpdG9yOjpTZXJ2ZXJBY3Rpb25FdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0EIntcImlkXCI6XCI4Yjk1N2MzYy0xYWY5LTc5MWYtYTE1Ny03Y2VjOWYyNmZkZWZcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubWFycXVlZS50aXRsZVwiLFwidmlzaWJsZVwiOnRydWUsXCJwYXJlbnRQYW5lSWRcIjpcIjMxMWFmM2FmLTZlMDQtMWRkOS00OGYzLTNlODJmMDFiOGNiNFwiLFwiY29sbGFwc2VkXCI6ZmFsc2UsXCJoYXNNYXJnaW5zXCI6ZmFsc2UsXCJpbmZvVG9vbHRpcFwiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubWFycXVlZS50aXRsZVwiLFwiZGVzY3JpcHRpb25cIjpbXCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubWFycXVlZVBhbmUudG9vbHRpcFwiXX0sXCJpdGVtc1wiOlt7XCJpZFwiOlwiYmIxZmI3YjEtNDgxNy02Mzc5LTk4Y2MtOGM3NzVjZjk4YjBiXCIsXCJwYW5lSWRcIjpcIjhiOTU3YzNjLTFhZjktNzkxZi1hMTU3LTdjZWM5ZjI2ZmRlZlwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlN1YlBhbmVcIn1dLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0iIntcImlkXCI6XCJlNTM4MWEzMC1iMTJkLTA4ZjYtYTg3My02MzI0YjIyZjMzNTRcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLnJvb3RQYW5lLnRpdGxlXCIsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhcmVudFBhbmVJZFwiOlwiNTNiN2VhNTgtMzg5Mi02OTk4LTQwYzgtMTIwMzA4MGI2NjE4XCIsXCJjb2xsYXBzZWRcIjpmYWxzZSxcImhhc01hcmdpbnNcIjpmYWxzZSxcImluZm9Ub29sdGlwXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wucm9vdFBhbmUudGl0bGVcIixcImRlc2NyaXB0aW9uXCI6W1wicmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5yb290UGFuZS50b29sdGlwXCJdfSxcIml0ZW1zXCI6W3tcImlkXCI6XCI2MTIxZTk4NC1kNWEwLTEzNWQtYmMwYy02ODdkZmU3NWJlOTZcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpEcm9wZG93blwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJlNTM4MWEzMC1iMTJkLTA4ZjYtYTg3My02MzI0YjIyZjMzNTRcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCI5YjZkNGQ5MS00ZWU4LTA0MWUtNWZjZi0yNzIyZDZmZTgzNDdcIixcInZhbHVlXCI6MixcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5tb3VzZUNvbnRyb2xNb2RlLnRpdGxlXCIsXCJ0b29sdGlwXCI6e1widGl0bGVcIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5tb3VzZUNvbnRyb2xNb2RlLnRvb2x0aXAudGl0bGVcIixcInByb3BzXCI6W1wiW34qaW5wdXR8JGlkPWVkaXRvcjptb2RhbFRvb2w6c2VsZWN0aW9uOkN1cnNvck1vZGVDb250cm9sS2V5YmluZGluZzp0b2dnbGVNb3VzZVRyYWNraW5nfCRmb3JtYXQ9WyppbnB1dF1+XVwiXX0sXCJkZXNjcmlwdGlvblwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLm1vdXNlQ29udHJvbE1vZGUudG9vbHRpcFwiLFwicHJvcHNcIjpbXCJbfipuZXdMaW5lfl1bfipuZXdMaW5lfl1cIixcIlt+KmlucHV0fCRpZD1lZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6dG9nZ2xlTW91c2VUcmFja2luZ3wkZm9ybWF0PVsqaW5wdXRdfl1cIl19fSxcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJkcm9wZG93bkl0ZW1zXCI6W3tcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLm1vdXNlQ29udHJvbE1vZGUua2V5Ym9hcmRcIixcInZhbHVlXCI6MH0se1wibGFiZWxcIjpcInJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wubW91c2VDb250cm9sTW9kZS5rZXlib2FyZEFuZE1vdXNlXCIsXCJ2YWx1ZVwiOjJ9LHtcImxhYmVsXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLm1vdXNlQ29udHJvbE1vZGUuZml4ZWRcIixcInZhbHVlXCI6M31dLFwibWF4VmlzaWJsZUVudHJpZXNcIjo1fX0se1wiaWRcIjpcIjVkOTlmOWQ1LWJhODctNzg2ZS05NGNhLWVmYjc0Zjk4MmIzOVwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOk51bWJlclwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjpmYWxzZSxcInBhbmVJZFwiOlwiZTUzODFhMzAtYjEyZC0wOGY2LWE4NzMtNjMyNGIyMmYzMzU0XCIsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiNDkwMzcxMDAtMDEwOC03NGU1LWZmZjktMjM1NGZiN2I1ZGNjXCIsXCJ2YWx1ZVwiOjUsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wuZml4ZWREaXN0YW5jZS5zbGlkZXIudGl0bGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wuZml4ZWREaXN0YW5jZS5zbGlkZXIudG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZSxcInZhcmlhbnRcIjoxLFwibWluXCI6MSxcIm1heFwiOjMyLFwiaXNJbnRlZ2VyXCI6dHJ1ZX19LHtcImlkXCI6XCIzMWQ4NmRiMS1hMzRiLTQxOGUtZjc5OC0wMmEyYzNiMmUxYWJcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpUb2dnbGVHcm91cFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJlNTM4MWEzMC1iMTJkLTA4ZjYtYTg3My02MzI0YjIyZjMzNTRcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCJjNzFjYjZmZC1lNjFlLWE4YTUtNGU3My03ZDkxYTFjYjc5MTJcIixcInZhbHVlXCI6MCxcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5jdXJzb3JUYXJnZXRNb2RlLnRpdGxlXCIsXCJ0b29sdGlwXCI6e1widGl0bGVcIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5jdXJzb3JUYXJnZXRNb2RlLnRvb2x0aXAudGl0bGVcIixcInByb3BzXCI6W1wiW34qaW5wdXR8JGlkPWVkaXRvcjptb2RhbFRvb2w6c2VsZWN0aW9uOkN1cnNvck1vZGVDb250cm9sS2V5YmluZGluZzp0b2dnbGVCbG9ja1RhcmdldE1vZGV8JGZvcm1hdD1bKmlucHV0XX5dXCJdfSxcImRlc2NyaXB0aW9uXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wuY3Vyc29yVGFyZ2V0TW9kZS50b29sdGlwXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6dG9nZ2xlQmxvY2tUYXJnZXRNb2RlfCRmb3JtYXQ9WyppbnB1dF1+XVwiXX19LFwiaGlkZGVuTGFiZWxcIjpmYWxzZSxcIml0ZW1zXCI6W3tcInRvb2x0aXBcIjp7XCJ0aXRsZVwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmN1cnNvclRhcmdldE1vZGUuYmxvY2tcIixcInByb3BzXCI6W1wiW34qaW5wdXR8JGlkPWVkaXRvcjptb2RhbFRvb2w6c2VsZWN0aW9uOkN1cnNvck1vZGVDb250cm9sS2V5YmluZGluZzp0b2dnbGVCbG9ja1RhcmdldE1vZGV8JGZvcm1hdD1bKmlucHV0XX5dXCJdfSxcImRlc2NyaXB0aW9uXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wuY3Vyc29yVGFyZ2V0TW9kZS5ibG9jay50b29sdGlwXCIsXCJwcm9wc1wiOltcIlt+Km5ld0xpbmV+XVt+Km5ld0xpbmV+XVwiLFwiW34qaW5wdXR8JGlkPWVkaXRvcjptb2RhbFRvb2w6c2VsZWN0aW9uOkN1cnNvck1vZGVDb250cm9sS2V5YmluZGluZzp0b2dnbGVCbG9ja1RhcmdldE1vZGV8JGZvcm1hdD1bKmlucHV0XX5dXCJdfX0sXCJ2YWx1ZVwiOjAsXCJpY29uXCI6XCJwYWNrOi8vdGV4dHVyZXMvZWRpdG9yL2Jsb2NrLW1vZGUucG5nXCJ9LHtcInRvb2x0aXBcIjp7XCJ0aXRsZVwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLkN1cnNvck1vZGVDb250cm9sLmN1cnNvclRhcmdldE1vZGUuZmFjZVwiLFwicHJvcHNcIjpbXCJbfippbnB1dHwkaWQ9ZWRpdG9yOm1vZGFsVG9vbDpzZWxlY3Rpb246Q3Vyc29yTW9kZUNvbnRyb2xLZXliaW5kaW5nOnRvZ2dsZUJsb2NrVGFyZ2V0TW9kZXwkZm9ybWF0PVsqaW5wdXRdfl1cIl19LFwiZGVzY3JpcHRpb25cIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5jdXJzb3JUYXJnZXRNb2RlLmZhY2UudG9vbHRpcFwiLFwicHJvcHNcIjpbXCJbfipuZXdMaW5lfl1bfipuZXdMaW5lfl1cIixcIlt+KmlucHV0fCRpZD1lZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvbjpDdXJzb3JNb2RlQ29udHJvbEtleWJpbmRpbmc6dG9nZ2xlQmxvY2tUYXJnZXRNb2RlfCRmb3JtYXQ9WyppbnB1dF1+XVwiXX19LFwidmFsdWVcIjoxLFwiaWNvblwiOlwicGFjazovL3RleHR1cmVzL2VkaXRvci9mYWNlLW1vZGUucG5nXCJ9XSxcImhpZGRlbkVudHJ5TGFiZWxzXCI6dHJ1ZX19LHtcImlkXCI6XCI3ZWMyN2Q5MC1hNWY3LWJkMDAtNmE1Ny1hZTdlNzk2Y2FmZjFcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCb29sZWFuXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImU1MzgxYTMwLWIxMmQtMDhmNi1hODczLTYzMjRiMjJmMzM1NFwiLFwidmFsdWVcIjp0cnVlLFwib2JzZXJ2YWJsZVZhbHVlSWRcIjpcImYyMWE5ODlmLTExMjItYjhkMS1kMzNmLTcyNDJkMzc3YmM2OVwiLFwib3B0aW9uc1wiOntcInZhcmlhbnRcIjowLFwidGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3IuQ3Vyc29yTW9kZUNvbnRyb2wucHJvamVjdFRocm91Z2hXYXRlci50aXRsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5DdXJzb3JNb2RlQ29udHJvbC5wcm9qZWN0VGhyb3VnaFdhdGVyLnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2V9fV0sXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf0DIntcImlkXCI6XCI1M2I3ZWE1OC0zODkyLTY5OTgtNDBjOC0xMjAzMDgwYjY2MThcIixcInBhbmVUeXBlXCI6MixcInRpdGxlXCI6XCJIaWRkZW4gQ3Vyc29yIENvbnRyb2wgSG9sZGVyIFBhbmVcIixcInZpc2libGVcIjp0cnVlLFwicGFyZW50UGFuZUlkXCI6XCJjYTIzOTU4Yy1kMjRhLWRlYzAtYTQ4Ni0xZmI0MGYxZjkwNDhcIixcImNvbGxhcHNlZFwiOmZhbHNlLFwiaGFzRXhwYW5kZXJcIjpmYWxzZSxcIml0ZW1zXCI6W3tcImlkXCI6XCJlNTM4MWEzMC1iMTJkLTA4ZjYtYTg3My02MzI0YjIyZjMzNTRcIixcInBhbmVJZFwiOlwiNTNiN2VhNTgtMzg5Mi02OTk4LTQwYzgtMTIwMzA4MGI2NjE4XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6U3ViUGFuZVwifV0sXCJ0eXBlXCI6MX0iCgEWRWRpdG9yOjpTZXJ2ZXJVWEV2ZW50cwAA',
        routeToManager: false
    },
    {
        variant: 'Editor::Network::DataStoreEventPayload',
        b64: 'E0NvbW1vbjpOZXR3b3JrRXZlbnQGY3VzdG9tAf05IntcImlkXCI6XCJjYTIzOTU4Yy1kMjRhLWRlYzAtYTQ4Ni0xZmI0MGYxZjkwNDhcIixcInBhbmVUeXBlXCI6MSxcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wuc2V0dGluZ3NQYW5lLnRpdGxlXCIsXCJ2aXNpYmxlXCI6dHJ1ZSxcIml0ZW1zXCI6W3tcImlkXCI6XCI5MmJmYTZiNy03ZDk4LTQ3NjctMGVkZS1kMjc1N2JkNDI3NDBcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpUb2dnbGVHcm91cFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJjYTIzOTU4Yy1kMjRhLWRlYzAtYTQ4Ni0xZmI0MGYxZjkwNDhcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCJiNDU3MDA4Ni1lOWQwLWY5MjYtYzE1YS0xM2I2YmM5N2Y4ZjRcIixcInZhbHVlXCI6MSxcIm9wdGlvbnNcIjp7XCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLm1vZGVTZWxlY3Rpb24udGl0bGVcIixcInRvb2x0aXBcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5tb2RlU2VsZWN0aW9uLnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJpdGVtc1wiOlt7XCJ2YWx1ZVwiOjEsXCJpY29uXCI6XCJtYXJxdWVlSWNvblwiLFwidG9vbHRpcFwiOntcInRpdGxlXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5tb2RlU2VsZWN0aW9uLm1hcnF1ZWUudGl0bGVcIixcInByb3BzXCI6W1wiW34qaW5wdXR8JGlkPWVkaXRvcjp0b29sTW9kZUtleUJpbmRpbmc6dG9nZ2xlU2VsZWN0aW9ufCRmb3JtYXQ9WyppbnB1dF1+XVwiXX0sXCJkZXNjcmlwdGlvblwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubW9kZVNlbGVjdGlvbi5tYXJxdWVlLnRvb2x0aXBcIixcInByb3BzXCI6W1wiW34qbmV3TGluZX5dW34qbmV3TGluZX5dXCIsXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnRvb2xNb2RlS2V5QmluZGluZzp0b2dnbGVTZWxlY3Rpb258JGZvcm1hdD1bKmlucHV0XX5dXCJdfX19LHtcInZhbHVlXCI6MixcImljb25cIjpcImJydXNoSWNvblwiLFwidG9vbHRpcFwiOntcInRpdGxlXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5tb2RlU2VsZWN0aW9uLmZyZWVoYW5kLnRpdGxlXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnRvZ2dsZVNlbGVjdGlvbnwkZm9ybWF0PVsqaW5wdXRdfl1cIl19LFwiZGVzY3JpcHRpb25cIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLm1vZGVTZWxlY3Rpb24uZnJlZWhhbmQudG9vbHRpcFwiLFwicHJvcHNcIjpbXCJbfipuZXdMaW5lfl1bfipuZXdMaW5lfl1cIixcIlt+KmlucHV0fCRpZD1lZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnRvZ2dsZVNlbGVjdGlvbnwkZm9ybWF0PVsqaW5wdXRdfl1cIl19fX0se1widmFsdWVcIjozLFwiaWNvblwiOlwiZXllRHJvcHBlckljb25cIixcInRvb2x0aXBcIjp7XCJ0aXRsZVwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubW9kZVNlbGVjdGlvbi5tYWdpYy50aXRsZVwiLFwicHJvcHNcIjpbXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnRvb2xNb2RlS2V5QmluZGluZzp0b2dnbGVTZWxlY3Rpb258JGZvcm1hdD1bKmlucHV0XX5dXCJdfSxcImRlc2NyaXB0aW9uXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5tb2RlU2VsZWN0aW9uLm1hZ2ljLnRvb2x0aXBcIixcInByb3BzXCI6W1wiW34qbmV3TGluZX5dW34qbmV3TGluZX5dXCIsXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnRvb2xNb2RlS2V5QmluZGluZzp0b2dnbGVTZWxlY3Rpb258JGZvcm1hdD1bKmlucHV0XX5dXCJdfX19LHtcInZhbHVlXCI6NCxcImljb25cIjpcImRyYWdJY29uXCIsXCJ0b29sdGlwXCI6e1widGl0bGVcIjp7XCJpZFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLm1vZGVTZWxlY3Rpb24ucXVpY2tNb3ZlLnRpdGxlXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOnF1aWNrTW92ZU1vZGV8JGZvcm1hdD1bKmlucHV0XX5dXCJdfSxcImRlc2NyaXB0aW9uXCI6e1wiaWRcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5tb2RlU2VsZWN0aW9uLnF1aWNrTW92ZS50b29sdGlwXCIsXCJwcm9wc1wiOltcIlt+Km5ld0xpbmV+XVt+Km5ld0xpbmV+XVwiXX19LFwiZW5hYmxlZFwiOmZhbHNlfV0sXCJoaWRkZW5FbnRyeUxhYmVsc1wiOnRydWV9fSx7XCJpZFwiOlwiZGJhODllNTctZGQ5Mi05MjgxLTIzNzQtYmNmMzUzOGZkZjQ5XCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VGV4dFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjpmYWxzZSxcInBhbmVJZFwiOlwiY2EyMzk1OGMtZDI0YS1kZWMwLWE0ODYtMWZiNDBmMWY5MDQ4XCIsXCJ2YWx1ZVwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wucXVpY2tNb3ZlLm5vc2VsZWN0aW9uXCJ9LFwib3B0aW9uc1wiOntcImJvcmRlclwiOnRydWUsXCJhbGlnbm1lbnRcIjowfX0se1wiaWRcIjpcImU3Y2I0Y2I0LTExMzktMjM0OS00ZTdkLWFjNjVmYzNlNWI2MVwiLFwicGFuZUlkXCI6XCJjYTIzOTU4Yy1kMjRhLWRlYzAtYTQ4Ni0xZmI0MGYxZjkwNDhcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6ZmFsc2UsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6U3ViUGFuZVwifSx7XCJpZFwiOlwiNTQzOGQ0OGItZTY2ZC03ZmM0LTc5MmEtY2FhZDVjNzkyZWZkXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6VmVjdG9yM1wiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjpmYWxzZSxcInBhbmVJZFwiOlwiY2EyMzk1OGMtZDI0YS1kZWMwLWE0ODYtMWZiNDBmMWY5MDQ4XCIsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiMTcxNWNhZWYtZGYyMi0yN2FhLTc0MjEtNzhjNDNjMzNlNjZiXCIsXCJ2YWx1ZVwiOntcInhcIjowLFwieVwiOjAsXCJ6XCI6MH0sXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5xdWlja01vdmUuZGlyZWN0aW9ucy5zZXRwb3NpdGlvbi50aXRsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrTW92ZS5kaXJlY3Rpb25zLnNldHBvc2l0aW9uLnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJpc0ludGVnZXJcIjpmYWxzZX19LHtcImlkXCI6XCI3ZGQyZDM3OC1iODRlLWQ4ODMtN2VmNS1kNmMwMGU4MGNlYTNcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpCdXR0b25cIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6ZmFsc2UsXCJwYW5lSWRcIjpcImNhMjM5NThjLWQyNGEtZGVjMC1hNDg2LTFmYjQwZjFmOTA0OFwiLFwib3B0aW9uc1wiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wucXVpY2tNb3ZlLmRpcmVjdGlvbnMuc2V0cG9zaXRpb24uY29tbWl0LnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wucXVpY2tNb3ZlLmRpcmVjdGlvbnMuc2V0cG9zaXRpb24uY29tbWl0LnRvb2x0aXBcIn19LHtcImlkXCI6XCIzZjA2YWMzNC0yYzgxLTBiODctNGIwOS1jMzg3MmE4YWIzODdcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpEaXZpZGVyXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImNhMjM5NThjLWQyNGEtZGVjMC1hNDg2LTFmYjQwZjFmOTA0OFwifSx7XCJpZFwiOlwiMWJmZDUwYTMtMTgxZi1jMWY3LTQ0OGItYjA5YmFlOTYzMmVlXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6Qm9vbGVhblwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJjYTIzOTU4Yy1kMjRhLWRlYzAtYTQ4Ni0xZmI0MGYxZjkwNDhcIixcInZhbHVlXCI6ZmFsc2UsXCJvYnNlcnZhYmxlVmFsdWVJZFwiOlwiMmUxNjg5NTktOTZmZi05ZjM4LWFiZWItZDViOTA0ZDUwMDc4XCIsXCJvcHRpb25zXCI6e1widmFyaWFudFwiOjAsXCJ0aXRsZVwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLm1vZGVTZWxlY3Rpb24udXNlU2ltcGxlU2VsZWN0aW9uLnRpdGxlXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wubW9kZVNlbGVjdGlvbi51c2VTaW1wbGVTZWxlY3Rpb24udG9vbHRpcFwiLFwiaGlkZGVuTGFiZWxcIjpmYWxzZX19LHtcImlkXCI6XCI1NTlhMGQwMy1lNmJhLWM4ZWQtMGZhZS03MGRhYjk4M2JjZGVcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpUb2dnbGVHcm91cFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJjYTIzOTU4Yy1kMjRhLWRlYzAtYTQ4Ni0xZmI0MGYxZjkwNDhcIixcIm9ic2VydmFibGVWYWx1ZUlkXCI6XCJiNGE3N2IwZC04ZWFlLTA5OTMtOTIzYi01Mzc0MGVmMWVkMThcIixcInZhbHVlXCI6LTEsXCJvcHRpb25zXCI6e1widGl0bGVcIjpcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC5xdWlja0FjdGlvbi50aXRsZVwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrQWN0aW9uLnRvb2x0aXBcIixcImhpZGRlbkxhYmVsXCI6ZmFsc2UsXCJpdGVtc1wiOlt7XCJ2YWx1ZVwiOjEsXCJsYWJlbFwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wucXVpY2tBY3Rpb24uY2xlYXJTZWxlY3Rpb25cIixcInByb3BzXCI6W1wiW34qaW5wdXR8JGlkPWVkaXRvcjp0b29sTW9kZUtleUJpbmRpbmc6ZGVzZWxlY3RTZWxlY3Rpb258JGZvcm1hdD1bKmlucHV0XX5dXCJdfSxcImljb25cIjpcIm1hcnF1ZWVSZW1vdmVJY29uXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wucXVpY2tBY3Rpb24uY2xlYXJTZWxlY3Rpb24udG9vbHRpcFwifSx7XCJ2YWx1ZVwiOjIsXCJsYWJlbFwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wucXVpY2tBY3Rpb24uZmlsbFNlbGVjdGlvblwiLFwicHJvcHNcIjpbXCJbfippbnB1dHwkaWQ9ZWRpdG9yOnRvb2xNb2RlS2V5QmluZGluZzpmaWxsU2VsZWN0aW9ufCRmb3JtYXQ9WyppbnB1dF1+XVwiXX0sXCJpY29uXCI6XCJmaWxsSWNvblwiLFwidG9vbHRpcFwiOlwicmVzb3VyY2VQYWNrLmVkaXRvci5zZWxlY3Rpb25Ub29sLnF1aWNrQWN0aW9uLmZpbGxTZWxlY3Rpb24udG9vbHRpcFwifSx7XCJ2YWx1ZVwiOjMsXCJsYWJlbFwiOntcImlkXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wucXVpY2tBY3Rpb24uZGVsZXRlU2VsZWN0aW9uXCIsXCJwcm9wc1wiOltcIlt+KmlucHV0fCRpZD1lZGl0b3I6dG9vbE1vZGVLZXlCaW5kaW5nOmRlbGV0ZXwkZm9ybWF0PVsqaW5wdXRdfl1cIl19LFwiaWNvblwiOlwidHJhc2hDYW5JY29uXCIsXCJ0b29sdGlwXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wucXVpY2tBY3Rpb24uZGVsZXRlU2VsZWN0aW9uLnRvb2x0aXBcIn1dLFwiaGlkZGVuRW50cnlMYWJlbHNcIjp0cnVlfX0se1wiaWRcIjpcIjJkM2MyMjU0LWExZGEtZWMwNC02ZjRkLWY1ZmZhMjYyMzc4MlwiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkRpdmlkZXJcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiY2EyMzk1OGMtZDI0YS1kZWMwLWE0ODYtMWZiNDBmMWY5MDQ4XCJ9LHtcImlkXCI6XCI1NTM3YTllMi0yZjMxLWU1ZWQtZDMwNS01ZmMwZWM0M2YxNDZcIixcInBhbmVJZFwiOlwiY2EyMzk1OGMtZDI0YS1kZWMwLWE0ODYtMWZiNDBmMWY5MDQ4XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6U3ViUGFuZVwifSx7XCJpZFwiOlwiZThlM2M1MWQtZmY4Yy01OWM0LTJiYzItMmIwMTE2Yzg2OGRmXCIsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6RGl2aWRlclwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwicGFuZUlkXCI6XCJjYTIzOTU4Yy1kMjRhLWRlYzAtYTQ4Ni0xZmI0MGYxZjkwNDhcIn0se1wiaWRcIjpcIjUzYjdlYTU4LTM4OTItNjk5OC00MGM4LTEyMDMwODBiNjYxOFwiLFwicGFuZUlkXCI6XCJjYTIzOTU4Yy1kMjRhLWRlYzAtYTQ4Ni0xZmI0MGYxZjkwNDhcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpTdWJQYW5lXCJ9LHtcImlkXCI6XCIxZTc4NjMzMy1hMmZjLTAxY2YtNGVkZS02NTQxNTdhY2JmMzRcIixcInR5cGVOYW1lXCI6XCJlZGl0b3JVSTpEaXZpZGVyXCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJwYW5lSWRcIjpcImNhMjM5NThjLWQyNGEtZGVjMC1hNDg2LTFmYjQwZjFmOTA0OFwifSx7XCJpZFwiOlwiNzU5MWU1YjQtMDIyZi1mMWVhLTdjZjUtZmNmY2Q3Y2M5ZjIxXCIsXCJwYW5lSWRcIjpcImNhMjM5NThjLWQyNGEtZGVjMC1hNDg2LTFmYjQwZjFmOTA0OFwiLFwiZW5hYmxlXCI6dHJ1ZSxcInZpc2libGVcIjp0cnVlLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOlN1YlBhbmVcIn0se1wiaWRcIjpcIjJlYjkyYmIzLTljODAtNmZiMS04ZTU2LWQwYmZhMjFmZDYwN1wiLFwidHlwZU5hbWVcIjpcImVkaXRvclVJOkRpdmlkZXJcIixcImVuYWJsZVwiOnRydWUsXCJ2aXNpYmxlXCI6dHJ1ZSxcInBhbmVJZFwiOlwiY2EyMzk1OGMtZDI0YS1kZWMwLWE0ODYtMWZiNDBmMWY5MDQ4XCJ9LHtcImlkXCI6XCIzMTFhZjNhZi02ZTA0LTFkZDktNDhmMy0zZTgyZjAxYjhjYjRcIixcInBhbmVJZFwiOlwiY2EyMzk1OGMtZDI0YS1kZWMwLWE0ODYtMWZiNDBmMWY5MDQ4XCIsXCJlbmFibGVcIjp0cnVlLFwidmlzaWJsZVwiOnRydWUsXCJ0eXBlTmFtZVwiOlwiZWRpdG9yVUk6U3ViUGFuZVwifV0sXCJpbmZvVG9vbHRpcFwiOntcInRpdGxlXCI6XCJyZXNvdXJjZVBhY2suZWRpdG9yLnNlbGVjdGlvblRvb2wuc2V0dGluZ3NQYW5lLnRpdGxlXCIsXCJkZXNjcmlwdGlvblwiOltcInJlc291cmNlUGFjay5lZGl0b3Iuc2VsZWN0aW9uVG9vbC50b29sUmFpbC5kZXNjcmlwdGlvblwiLHtcImxpbmtcIjpcImh0dHBzOi8vYWthLm1zL0JlZHJvY2tFZGl0b3JTZWxlY3Rpb25cIixcInRleHRcIjpcInJlc291cmNlUGFjay5lZGl0b3IuaGVscC5sZWFybk1vcmVcIn1dfSxcImJvdW5kVG9vbElkXCI6XCJlZGl0b3I6bW9kYWxUb29sOnNlbGVjdGlvblwiLFwidHlwZVwiOjF9IgoBFkVkaXRvcjo6U2VydmVyVVhFdmVudHMAAA==',
        routeToManager: false
    }
] as const;
export default data;
